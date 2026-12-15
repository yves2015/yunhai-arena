import { connection, socket } from '@kit.NetworkKit';
import { webview } from '@kit.ArkWeb';
import { deviceInfo } from '@kit.BasicServicesKit';
import { util } from '@kit.ArkTS';

const PORT = 37681;
const MAX_LINE = 16384;
const MAX_QUEUE = 65536;
const CONNECT_ERROR = '连接失败，请确认房主仍在房间、房间号正确且双方在同一 Wi-Fi 下。';
const OPEN_ERROR = '无法创建房间，请检查 Wi-Fi 和网络权限，稍后重试。';

function privateIPv4(address: string): number {
  const octets = address.split('.');
  if (octets.length !== 4) return -1;
  let n = 0;
  for (const part of octets) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(part) || Number(part) > 255) return -1;
    n = n * 256 + Number(part);
  }
  if ((n >>> 24) === 10 || (n >>> 20) === 0xAC1 || (n >>> 16) === 0xC0A8) return n;
  return -1;
}

class WifiLink {
  ip: string;
  private prefix: number;

  constructor(ip: string, prefix: number) {
    this.ip = ip;
    this.prefix = prefix;
  }

  resolve(input: string): string {
    if (!/^~\d{1,3}\.\d{1,3}$/.test(input)) return input;
    return this.ip.split('.').slice(0, 2).join('.') + '.' + input.slice(1);
  }

  allows(address: string): boolean {
    const local = privateIPv4(this.ip);
    const other = privateIPv4(address);
    if (other < 0 || local === other) return false;
    const size = Math.pow(2, 32 - this.prefix);
    const base = local - local % size;
    return other > base && other < base + size - 1;
  }
}

async function wifiLink(input: string): Promise<WifiLink | undefined> {
  // The default network may be cellular even when Wi-Fi is connected without internet.
  let networks: connection.NetHandle[];
  try {
    networks = await connection.getAllNets();
  } catch {
    return undefined;
  }
  let first: WifiLink | undefined;
  for (const network of networks) {
    try {
      const types = (await connection.getNetCapabilities(network)).bearerTypes;
      if (!types.includes(connection.NetBearType.BEARER_WIFI) ||
        types.includes(connection.NetBearType.BEARER_VPN)) continue;
      const props = await connection.getConnectionProperties(network);
      for (const item of props.linkAddresses) {
        const ip = item.address.address;
        if (privateIPv4(ip) < 0 || !Number.isInteger(item.prefixLength) ||
          item.prefixLength < 1 || item.prefixLength > 30) continue;
        const link = new WifiLink(ip, item.prefixLength);
        if (!input || link.allows(link.resolve(input))) return link;
        if (!first) first = link;
      }
    } catch {
      // A network can disappear while the other interfaces are being inspected.
    }
  }
  return first;
}

type Channel = socket.TCPSocketConnection | socket.TCPSocket;

class Peer {
  id: number;
  channel: Channel;
  ready: boolean = false;
  input: string = '';
  output: string = '';
  sending: boolean = false;
  closing: boolean = false;
  closed: boolean = false;

  constructor(id: number, channel: Channel) {
    this.id = id;
    this.channel = channel;
  }

  end(): void {
    if (this.closed) return;
    this.closed = true;
    this.input = '';
    this.output = '';
    this.channel.close().catch(() => {});
  }

  drain(): void {
    this.closing = true;
    if (this.sending) {
      // Let the final game result or refusal reach the peer, but never wait indefinitely.
      setTimeout(() => this.end(), 500);
    } else {
      this.end();
    }
  }
}

export class LanBridge {
  private controller: webview.WebviewController;
  private server?: socket.TCPSocketServer;
  private serial: number = 0;
  private nextId: number = 1;
  private peers: Map<number, Peer> = new Map();
  private decoder: util.TextDecoder = util.TextDecoder.create('utf-8');
  private queue: Array<string> = [];
  private delivering: boolean = false;

  constructor(controller: webview.WebviewController) {
    this.controller = controller;
  }

  open(): void {
    this.close();
    this.start(this.serial, true, '');
  }

  join(address: string): void {
    this.close();
    this.start(this.serial, false, address);
  }

  send(id: number, line: string): void {
    const peer = this.peers.get(id);
    if (!peer || !peer.ready) return;
    if (typeof line !== 'string' || !line.length || line.length > MAX_LINE ||
      /[^\x20-\x7e]/.test(line) || peer.output.length + line.length + 1 > MAX_QUEUE) {
      this.lost(peer);
      return;
    }
    peer.output += line + '\n';
    if (!peer.sending) this.write(peer);
  }

  drop(id: number): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    this.peers.delete(id);
    peer.drain();
  }

  close(): void {
    this.serial++;
    this.queue.length = 0;
    const server = this.server;
    this.server = undefined;
    if (server) this.stopListening(server);
    this.peers.forEach((peer: Peer) => peer.drain());
    this.peers.clear();
  }

  private stopListening(server: socket.TCPSocketServer): void {
    if (deviceInfo.sdkApiVersion >= 20) {
      server.close().catch(() => {});
    }
  }

  private async start(epoch: number, hosting: boolean, input: string): Promise<void> {
    try {
      const link = await wifiLink(input);
      if (epoch !== this.serial) return;
      if (!link) {
        this.fail('请连接提供局域网 IPv4 地址的 Wi-Fi 后重试。');
      } else if (hosting) {
        if (deviceInfo.sdkApiVersion < 20) {
          this.fail('当前系统支持加入房间，请用较新系统的设备或电脑建房。');
          return;
        }
        await this.listen(epoch, link);
      } else {
        const address = link.resolve(input);
        if (!link.allows(address)) {
          this.fail('房间号不在当前网段，请核对数字并连接房主的 Wi-Fi。');
          return;
        }
        await this.connect(epoch, link, address);
      }
    } catch {
      if (epoch === this.serial) this.fail(hosting ? OPEN_ERROR : CONNECT_ERROR);
    }
  }

  private async listen(epoch: number, link: WifiLink): Promise<void> {
    const server = socket.constructTCPSocketServerInstance();
    let local: socket.NetAddress;
    try {
      await server.listen({ address: link.ip, port: PORT, family: 1 });
      if (epoch !== this.serial) {
        this.stopListening(server);
        return;
      }
      this.server = server;
      server.on('error', () => {
        if (this.server === server) this.fail(OPEN_ERROR);
      });
      // Some SDK versions fall back to an ephemeral port on bind conflict.
      local = await server.getLocalAddress();
    } catch {
      if (epoch === this.serial) this.fail(OPEN_ERROR);
      return;
    }
    if (epoch !== this.serial) return;
    if (local.port !== PORT || local.address !== link.ip) {
      this.fail('房间端口已占用，请关闭其他房间后重试。');
      return;
    }
    await server.setExtraOptions({ TCPNoDelay: true, reuseAddress: true, keepAlive: true }).catch(() => {});
    if (epoch !== this.serial) return;
    server.on('connect', (channel: socket.TCPSocketConnection) => {
      if (this.server !== server || this.peers.size >= 9) {
        channel.close().catch(() => {});
        return;
      }
      const peer = this.watch(this.nextId++, channel);
      channel.getRemoteAddress().then((remote: socket.NetAddress) => {
        if (link.allows(remote.address)) this.ready(peer);
        else this.drop(peer.id);
      }).catch(() => this.drop(peer.id));
    });
    this.notify('host', 0, link.ip);
  }

  private async connect(epoch: number, link: WifiLink, address: string): Promise<void> {
    const channel = socket.constructTCPSocketInstance();
    const peer = this.watch(0, channel);
    try {
      await channel.bind({ address: link.ip, port: 0, family: 1 });
      if (epoch !== this.serial) return;
      await channel.setExtraOptions({ TCPNoDelay: true, keepAlive: true }).catch(() => {});
      if (epoch !== this.serial) return;
      await channel.connect({ address: { address: address, port: PORT, family: 1 }, timeout: 5000 });
      this.ready(peer);
    } catch {
      this.lost(peer);
    }
  }

  private watch(id: number, channel: Channel): Peer {
    const peer = new Peer(id, channel);
    this.peers.set(id, peer);
    channel.on('message', (info: socket.SocketMessageInfo) => this.read(peer, info.message));
    channel.on('close', () => this.lost(peer));
    channel.on('error', () => this.lost(peer));
    return peer;
  }

  private ready(peer: Peer): void {
    if (this.peers.get(peer.id) !== peer) return;
    peer.ready = true;
    this.notify('peer', peer.id);
    this.lines(peer);
  }

  private read(peer: Peer, bytes: ArrayBuffer): void {
    if (this.peers.get(peer.id) !== peer) return;
    if (bytes.byteLength > MAX_QUEUE || (!peer.ready && peer.input.length + bytes.byteLength > MAX_QUEUE)) {
      this.lost(peer);
      return;
    }
    const chunk = this.decoder.decodeToString(new Uint8Array(bytes));
    if (/[^\x20-\x7e\n]/.test(chunk) || chunk.length !== bytes.byteLength) {
      this.lost(peer);
      return;
    }
    peer.input += chunk;
    // The first TCP segment can arrive before connect/getRemoteAddress has resolved.
    if (peer.ready) this.lines(peer);
  }

  private lines(peer: Peer): void {
    let end = peer.input.indexOf('\n');
    while (end >= 0) {
      if (end === 0 || end > MAX_LINE || this.queue.length >= 256) {
        this.lost(peer);
        return;
      }
      this.notify('message', peer.id, peer.input.slice(0, end));
      peer.input = peer.input.slice(end + 1);
      end = peer.input.indexOf('\n');
    }
    if (peer.input.length > MAX_LINE) this.lost(peer);
  }

  private async write(peer: Peer): Promise<void> {
    peer.sending = true;
    try {
      while (!peer.closed && peer.output.length) {
        const data = peer.output;
        peer.output = '';
        await peer.channel.send({ data: data });
      }
    } catch {
      this.lost(peer);
    } finally {
      peer.sending = false;
      if (peer.closing) peer.end();
    }
  }

  private lost(peer: Peer): void {
    if (this.peers.get(peer.id) !== peer) return;
    this.peers.delete(peer.id);
    peer.end();
    if (peer.ready) this.notify('left', peer.id);
    else if (peer.id === 0) this.fail(CONNECT_ERROR);
  }

  private fail(message: string): void {
    this.close();
    this.notify('error', 0, message);
  }

  private notify(type: string, id: number, data: string = ''): void {
    // Only fixed event names and numeric IDs become code. Always quote untrusted frames.
    this.queue.push("window.lanEvent('" + type + "'," + id + "," + JSON.stringify(data) + ");");
    if (!this.delivering) this.deliver();
  }

  private async deliver(): Promise<void> {
    this.delivering = true;
    try {
      while (this.queue.length) {
        const events = this.queue.join('');
        this.queue.length = 0;
        await this.controller.runJavaScript(events);
      }
    } catch {
      // If the page has gone away, do not leave an unreachable room running.
      this.close();
    } finally {
      this.delivering = false;
    }
  }
}
