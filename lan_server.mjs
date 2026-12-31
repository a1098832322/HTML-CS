#!/usr/bin/env node
// 雨夜听雨园 · 局域网联机服务端（零外部依赖，仅使用 Node.js 内置模块）
// 用法：node lan_server.mjs [--port 8080]
// 功能：同端口提供 game.html HTTP 访问 + /ws RFC6455 WebSocket 权威房间同步
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAME_HTML = path.join(__dirname, 'game.html');
const VIVILAND_JS = path.join(__dirname, 'viviland_map.js');
const JSNU_JS = path.join(__dirname, 'jsnu_map.js');
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

// 解析端口参数
const argPortIdx = process.argv.indexOf('--port');
const PORT = Number(
  (argPortIdx >= 0 && process.argv[argPortIdx + 1]) ||
  process.env.PORT ||
  8080
);

// ---------------- 地图出生点与地面高度（与 game.html 保持一致） ----------------
const CONV_POLY = [[5.5, -6.8], [12.5, -6.8], [12.5, 0], [7.7, 0], [5.5, -2.2]];
function inPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
  }
  return inside;
}
function groundY(x, z) {
  if (x >= -8.67 && x <= -6.33 && z >= -9.15 && z <= -3.35) {
    const t = (-3.35 - z) / 5.8;
    return 0.22 + 1.12 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, t))), 0.88);
  }
  if (x >= -20.5 && x <= -3.5 && z >= -20.5 && z <= -0.5) return 0.22;
  if (inPoly(x, z, CONV_POLY)) return 0.13;
  if ((z >= 1.5 && z <= 7.5) || (x >= -2 && x <= 4 && z >= -20.5 && z <= 1.5)) return 0.0;
  return 0.12;
}

const WAYPOINTS = {
  W1: [0.0, 8.4], W2: [0.0, 4.5], W3: [-9.2, 4.5], W4: [-7.5, 1.2], W5: [-7.5, -1.4],
  W6: [-7.5, -6.25], W7: [-7.5, -9.55], W8: [-4.25, -9.2], W9: [-4.25, -7.6],
  W10: [-2.7, -7.6], W11: [1.0, -8.0], W12: [1.0, -16.0], W13: [14.0, 4.5],
  W14: [-11.4, -9.2], W15: [-15.6, -9.2], W16: [-16.4, -6.2], W17: [-15.4, -3.3],
  W18: [-12.8, -2.9], W7B: [-10.2, -9.6], W7C: [-5.4, -9.55], W18B: [-9.6, -2.9],
};
const SOLO_SPAWNS = Object.entries(WAYPOINTS).map(([id, [x, z]]) => ({ id, x, z }));
const TEAM_SPAWNS = [
  // 青队 (0)
  [
    { id: 'W15', x: -15.6, z: -9.2, yaw: 0 },
    { id: 'W16', x: -16.4, z: -6.2, yaw: 90 },
    { id: 'W17', x: -15.4, z: -3.3, yaw: 0 },
    { id: 'W18', x: -12.8, z: -2.9, yaw: 45 },
  ],
  // 赤队 (1)
  [
    { id: 'W10', x: -2.7, z: -7.6, yaw: 25 },
    { id: 'W11', x: 1.0, z: -8.0, yaw: 0 },
    { id: 'W13', x: 14.0, z: 4.5, yaw: 270 },
    { id: 'W12', x: 1.0, z: -16.0, yaw: 180 },
  ],
];

function pickSoloSpawn(others, lastId) {
  const ranked = SOLO_SPAWNS
    .filter(p => p.id !== lastId)
    .map(p => {
      const dist = others.length
        ? Math.min(30, ...others.map(a => Math.hypot(a.x - p.x, a.z - p.z)))
        : 30;
      return { p, dist };
    })
    .sort((a, b) => b.dist - a.dist);
  const pool = ranked.filter(r => r.dist >= 6).length
    ? ranked.filter(r => r.dist >= 6)
    : ranked.slice(0, 3);
  const chosen = pool[Math.floor(Math.random() * pool.length)].p;
  return { id: chosen.id, x: chosen.x, y: groundY(chosen.x, chosen.z), z: chosen.z, yaw: Math.random() * 360, pitch: 0 };
}

function getLanIPs() {
  const nets = os.networkInterfaces();
  const out = [];
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) out.push(net.address);
    }
  }
  return out;
}

// ---------------- 原生 RFC 6455 WebSocket 封装 ----------------
function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

class WsClient {
  constructor(socket, id) {
    this.socket = socket;
    this.id = id;
    this.name = '玩家' + id;
    this.roomId = null;
    this.closed = false;
    this.buf = Buffer.alloc(0);
    this.alivePong = true;
    this.rtt = 0;

    socket.setNoDelay(true);
    socket.on('data', chunk => this._onData(chunk));
    socket.on('close', () => this._handleClose());
    socket.on('error', () => this._handleClose());
  }

  send(obj) {
    if (this.closed || this.socket.destroyed) return;
    try {
      const data = Buffer.from(JSON.stringify(obj), 'utf8');
      this.socket.write(encodeWsFrame(0x1, data));
    } catch {
      this._handleClose();
    }
  }

  ping() {
    if (this.closed || this.socket.destroyed) return;
    try {
      this.socket.write(encodeWsFrame(0x9, Buffer.alloc(0)));
    } catch {
      this._handleClose();
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.socket.write(encodeWsFrame(0x8, Buffer.alloc(0)));
      this.socket.end();
    } catch {}
  }

  _handleClose() {
    if (this.closed) return;
    this.closed = true;
    onClientDisconnect(this);
  }

  _onData(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    while (this.buf.length >= 2) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;

      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        const big = this.buf.readBigUInt64BE(2);
        if (big > 262144n) { this.close(); return; }
        len = Number(big);
        offset = 10;
      }

      if (len > 262144) { this.close(); return; }
      const maskLen = masked ? 4 : 0;
      const frameLen = offset + maskLen + len;
      if (this.buf.length < frameLen) return;

      let payload = this.buf.subarray(offset + maskLen, frameLen);
      if (masked) {
        const mask = this.buf.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(len);
        for (let i = 0; i < len; i++) unmasked[i] = payload[i] ^ mask[i & 3];
        payload = unmasked;
      }
      this.buf = this.buf.subarray(frameLen);

      if (opcode === 0x8) {
        this._handleClose();
        return;
      } else if (opcode === 0x9) {
        try { this.socket.write(encodeWsFrame(0xA, payload)); } catch {}
      } else if (opcode === 0xA) {
        this.alivePong = true;
      } else if (opcode === 0x1) {
        let msg;
        try { msg = JSON.parse(payload.toString('utf8')); } catch { continue; }
        onClientMessage(this, msg);
      }
    }
  }
}

// ---------------- 房间与权威对局状态 ----------------
const clients = new Map();
const rooms = new Map();
let nextClientId = 1;
let nextDropId = 1;

const MAX_DAMAGE_BY_WEAPON = { rifle: 60, ak47: 60, m4a1: 52, awp: 175, pistol: 46, knife: 100 };
const VALID_GUNS = new Set(['rifle', 'ak47', 'm4a1', 'awp', 'pistol']);

function makeRoomCode() {
  for (let i = 0; i < 64; i++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function makePlayerState(client, team) {
  return {
    id: client.id,
    name: client.name,
    team,
    charId: client.charId || 'glados',
    score: 0,
    deaths: 0,
    hp: 100,
    alive: false,
    x: 0, y: 0.12, z: 12,
    yaw: 180, pitch: 0,
    vx: 0, vz: 0,
    speed: 0, stride: 0,
    onGround: true, crouching: false,
    weapon: 'rifle',
    reloading: false, reloadLeft: 0,
    muzzleT: 0, hitT: 0, deathT: 0,
    swingT: 0, swingDur: 0.28, jumpLandedT: 0,
    respawnT: 0,
    lastSpawnId: null,
    lastFireAt: 0,
    rtt: client.rtt || 0,
  };
}

function createRoom(host, opts = {}) {
  const code = (opts.roomId && /^[A-Za-z0-9]{2,8}$/.test(opts.roomId) && !rooms.has(opts.roomId.toUpperCase()))
    ? opts.roomId.toUpperCase()
    : makeRoomCode();
  const mode = opts.mode === 'team' ? 'team' : 'solo';
  const targetScore = Math.max(5, Math.min(50, Number(opts.targetScore) || 20));
  const room = {
    id: code,
    name: String(opts.roomName || (host.name + '的房间')).slice(0, 20),
    mode,
    targetScore,
    maxPlayers: Math.max(2, Math.min(8, Number(opts.maxPlayers) || 8)),
    hostId: host.id,
    phase: 'LOBBY', // LOBBY | PLAYING | RESULT
    round: 1,
    wins: [0, 0],
    winsTarget: 5,
    regulation: 9,
    duration: 600,
    elapsed: 0,
    roundBreak: 0,
    lastRound: null,
    result: null,
    players: new Map(),
    drops: new Map(),
  };
  rooms.set(code, room);
  return room;
}

function roomSummary(room) {
  return {
    id: room.id,
    name: room.name,
    mode: room.mode,
    phase: room.phase,
    count: room.players.size,
    maxPlayers: room.maxPlayers,
    targetScore: room.targetScore,
  };
}

function broadcastRoomList() {
  const list = [...rooms.values()].map(roomSummary);
  for (const c of clients.values()) {
    if (!c.roomId) c.send({ type: 'room_list', rooms: list });
  }
}

function roomRoster(room) {
  return [...room.players.values()].map(p => ({
    id: p.id, name: p.name, team: p.team, score: p.score, deaths: p.deaths,
    hp: p.hp, alive: p.alive, rtt: p.rtt,
  }));
}

function broadcastRoom(room, msg, excludeId = null) {
  for (const pid of room.players.keys()) {
    if (pid === excludeId) continue;
    clients.get(pid)?.send(msg);
  }
}

function broadcastRoomState(room) {
  broadcastRoom(room, {
    type: 'room_state',
    room: {
      id: room.id,
      name: room.name,
      mode: room.mode,
      phase: room.phase,
      hostId: room.hostId,
      targetScore: room.targetScore,
      maxPlayers: room.maxPlayers,
      round: room.round,
      wins: room.wins.slice(),
      winsTarget: room.winsTarget,
      regulation: room.regulation,
      duration: room.duration,
      elapsed: room.elapsed,
      roundBreak: room.roundBreak,
      lastRound: room.lastRound,
      result: room.result,
      players: roomRoster(room),
    },
  });
}

function assignTeamForNewPlayer(room) {
  if (room.mode !== 'team') return 0;
  let c0 = 0, c1 = 0;
  for (const p of room.players.values()) {
    if (p.team === 0) c0++; else c1++;
  }
  return c0 <= c1 ? 0 : 1;
}

function spawnPlayer(room, p, spawn) {
  p.x = spawn.x;
  p.y = spawn.y ?? groundY(spawn.x, spawn.z);
  p.z = spawn.z;
  p.yaw = spawn.yaw ?? 0;
  p.pitch = spawn.pitch ?? 0;
  p.vx = p.vz = p.speed = p.stride = 0;
  p.onGround = true; p.crouching = false;
  p.hp = 100; p.alive = true;
  p.weapon = 'rifle'; p.reloading = false; p.reloadLeft = 0;
  p.muzzleT = p.hitT = p.deathT = p.swingT = p.jumpLandedT = p.respawnT = 0;
  p.lastSpawnId = spawn.id || null;
}

function startRound(room) {
  room.elapsed = 0;
  room.roundBreak = 0;
  room.lastRound = null;
  room.drops.clear();
  const teamIdx = [0, 0];
  const placed = [];
  const spawns = {};
  for (const p of room.players.values()) {
    let sp;
    if (room.mode === 'team') {
      const list = TEAM_SPAWNS[p.team === 1 ? 1 : 0];
      const base = list[teamIdx[p.team === 1 ? 1 : 0] % list.length];
      teamIdx[p.team === 1 ? 1 : 0]++;
      sp = { id: base.id, x: base.x, y: groundY(base.x, base.z), z: base.z, yaw: base.yaw, pitch: 0 };
    } else {
      sp = pickSoloSpawn(placed, p.lastSpawnId);
    }
    spawnPlayer(room, p, sp);
    placed.push(p);
    spawns[p.id] = sp;
  }
  broadcastRoom(room, {
    type: 'round_start',
    round: room.round,
    mode: room.mode,
    duration: room.duration,
    targetScore: room.targetScore,
    wins: room.wins.slice(),
    spawns,
  });
  broadcastRoomState(room);
}

function startMatch(room) {
  room.phase = 'PLAYING';
  room.round = 1;
  room.wins = [0, 0];
  room.result = null;
  room.lastRound = null;
  for (const p of room.players.values()) {
    p.score = 0; p.deaths = 0;
  }
  startRound(room);
  broadcastRoomList();
}

function buildBoard(room) {
  const rows = [...room.players.values()]
    .map(p => ({ id: p.id, name: p.name, team: p.team, score: p.score, deaths: p.deaths }))
    .sort((a, b) => b.score - a.score || a.deaths - b.deaths || a.id - b.id);
  rows.forEach((r, i) => {
    r.rank = (i && r.score === rows[i - 1].score) ? rows[i - 1].rank : i + 1;
  });
  return rows;
}

function finishMatch(room, reason, winner) {
  room.phase = 'RESULT';
  room.roundBreak = 0;
  room.result = {
    reason,
    winner,
    wins: room.wins.slice(),
    round: room.round,
    board: buildBoard(room),
  };
  broadcastRoom(room, { type: 'match_end', result: room.result });
  broadcastRoomState(room);
  broadcastRoomList();
}

function endTeamRound(room, winner) {
  if (winner !== null) room.wins[winner]++;
  room.lastRound = {
    reason: winner === null ? 'DRAW' : 'ELIMINATION',
    winner,
    wins: room.wins.slice(),
    round: room.round,
  };
  broadcastRoom(room, { type: 'round_end', lastRound: room.lastRound });
  if (winner !== null && room.wins[winner] >= room.winsTarget) {
    finishMatch(room, 'FIVE_WINS', winner);
  } else {
    room.roundBreak = 2.6;
    broadcastRoomState(room);
  }
}

function leaveRoom(client) {
  if (!client.roomId) return;
  const room = rooms.get(client.roomId);
  client.roomId = null;
  if (!room) return;
  const leaving = room.players.get(client.id);
  room.players.delete(client.id);
  if (room.players.size === 0) {
    rooms.delete(room.id);
    broadcastRoomList();
    return;
  }
  if (room.hostId === client.id) {
    room.hostId = room.players.keys().next().value;
  }
  broadcastRoom(room, { type: 'player_left', id: client.id, name: leaving?.name || client.name });
  broadcastRoomState(room);
  broadcastRoomList();
}

function onClientDisconnect(client) {
  leaveRoom(client);
  clients.delete(client.id);
}

function onClientMessage(client, msg) {
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'ping') {
    if (Number.isFinite(msg.rtt)) {
      client.rtt = Math.max(0, Math.min(999, Math.round(msg.rtt)));
      const room = client.roomId ? rooms.get(client.roomId) : null;
      const p = room?.players.get(client.id);
      if (p) p.rtt = client.rtt;
    }
    client.send({ type: 'pong', t: msg.t });
    return;
  }

  if (msg.type === 'hello') {
    const clean = String(msg.name || '').trim().slice(0, 14);
    if (clean) client.name = clean;
    if (typeof msg.charId === 'string' && msg.charId.length <= 20) client.charId = msg.charId;
    client.send({
      type: 'welcome',
      id: client.id,
      name: client.name,
      ips: getLanIPs(),
      port: PORT,
      rooms: [...rooms.values()].map(roomSummary),
    });
    return;
  }

  if (msg.type === 'list_rooms') {
    client.send({ type: 'room_list', rooms: [...rooms.values()].map(roomSummary) });
    return;
  }

  if (msg.type === 'create_room') {
    leaveRoom(client);
    const clean = String(msg.name || '').trim().slice(0, 14);
    if (clean) client.name = clean;
    const room = createRoom(client, msg);
    const p = makePlayerState(client, 0);
    room.players.set(client.id, p);
    client.roomId = room.id;
    client.send({ type: 'joined_room', roomId: room.id, selfId: client.id });
    broadcastRoomState(room);
    broadcastRoomList();
    return;
  }

  if (msg.type === 'join_room') {
    const code = String(msg.roomId || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      client.send({ type: 'error', message: '未找到房间 ' + code });
      return;
    }
    if (room.players.size >= room.maxPlayers) {
      client.send({ type: 'error', message: '房间已满（最多 ' + room.maxPlayers + ' 人）' });
      return;
    }
    leaveRoom(client);
    const clean = String(msg.name || '').trim().slice(0, 14);
    if (clean) client.name = clean;
    const team = assignTeamForNewPlayer(room);
    const p = makePlayerState(client, team);
    room.players.set(client.id, p);
    client.roomId = room.id;
    client.send({ type: 'joined_room', roomId: room.id, selfId: client.id });

    // 如果对局正在进行，个人与团队竞技模式均立刻空投进场
    if (room.phase === 'PLAYING') {
      const others = [...room.players.values()].filter(x => x.id !== p.id && x.alive);
      let sp;
      if (room.mode === 'team') {
        const list = TEAM_SPAWNS[p.team === 1 ? 1 : 0];
        const base = list[Math.floor(Math.random() * list.length)];
        sp = { id: base.id, x: base.x, y: groundY(base.x, base.z), z: base.z, yaw: base.yaw, pitch: 0 };
      } else {
        sp = pickSoloSpawn(others, null);
      }
      spawnPlayer(room, p, sp);
      client.send({
        type: 'round_start',
        round: room.round,
        mode: room.mode,
        duration: room.duration,
        targetScore: room.targetScore,
        wins: room.wins.slice(),
        spawns: { [p.id]: sp },
        midJoin: true,
      });
      // 同步当前地面掉落武器
      for (const d of room.drops.values()) {
        client.send({ type: 'drop_spawn', drop: d });
      }
    }
    broadcastRoomState(room);
    broadcastRoomList();
    return;
  }

  if (msg.type === 'leave_room') {
    leaveRoom(client);
    client.send({ type: 'left_room', rooms: [...rooms.values()].map(roomSummary) });
    return;
  }

  const room = client.roomId ? rooms.get(client.roomId) : null;
  if (!room) return;
  const self = room.players.get(client.id);
  if (!self) return;

  if (msg.type === 'set_team') {
    if (room.phase !== 'LOBBY' || room.mode !== 'team') return;
    self.team = msg.team === 1 ? 1 : 0;
    broadcastRoomState(room);
    return;
  }

  if (msg.type === 'set_char') {
    if (typeof msg.charId === 'string' && msg.charId.length <= 20) {
      self.charId = client.charId = msg.charId;
      broadcastRoomState(room);
    }
    return;
  }

  if (msg.type === 'start_match') {
    if (room.hostId !== client.id) return;
    if (room.phase !== 'LOBBY' && room.phase !== 'RESULT') return;
    startMatch(room);
    return;
  }

  if (msg.type === 'back_lobby') {
    if (room.hostId !== client.id) return;
    room.phase = 'LOBBY';
    room.result = null;
    room.drops.clear();
    broadcastRoomState(room);
    broadcastRoomList();
    return;
  }

  if (room.phase !== 'PLAYING') return;

  if (msg.type === 'state') {
    if (!self.alive) return;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0));
    self.x = clamp(msg.x, -20, 20);
    self.y = clamp(msg.y, -1, 10);
    self.z = clamp(msg.z, -20, 20);
    self.yaw = Number.isFinite(msg.yaw) ? msg.yaw : self.yaw;
    self.pitch = clamp(msg.pitch, -1.5, 1.5);
    self.vx = clamp(msg.vx, -15, 15);
    self.vz = clamp(msg.vz, -15, 15);
    self.speed = clamp(msg.speed, 0, 15);
    self.stride = Number.isFinite(msg.stride) ? msg.stride : self.stride;
    self.onGround = !!msg.onGround;
    self.crouching = !!msg.crouching;
    if (VALID_GUNS.has(msg.weapon) || msg.weapon === 'knife') self.weapon = msg.weapon;
    if (typeof msg.charId === 'string' && msg.charId.length <= 20) self.charId = msg.charId;
    self.reloading = !!msg.reloading;
    self.reloadLeft = clamp(msg.reloadLeft, 0, 3);
    self.swingT = clamp(msg.swingT, 0, 1);
    self.swingDur = clamp(msg.swingDur || 0.28, 0.1, 1);
    self.jumpLandedT = clamp(msg.jumpLandedT, 0, 0.5);
    return;
  }

  if (msg.type === 'step') {
    if (!self.alive) return;
    broadcastRoom(room, {
      type: 'step_fx',
      id: self.id,
      origin: [self.x, self.y + 0.1, self.z],
      surface: msg.surface || 'wet',
      sprinting: !!msg.sprinting,
      crouching: !!msg.crouching,
      parity: msg.parity ? 1 : 0,
    }, self.id);
    return;
  }

  if (msg.type === 'fire') {
    if (!self.alive || room.roundBreak > 0) return;
    const now = Date.now();
    if (now - self.lastFireAt < 55) return; // 防异常连发洪泛
    self.lastFireAt = now;
    const weapon = (VALID_GUNS.has(msg.weapon) || msg.weapon === 'knife') ? msg.weapon : 'ak47';
    self.weapon = weapon;
    if (weapon !== 'knife') self.muzzleT = 0.10;
    else { self.swingT = msg.heavy ? 0.42 : 0.28; self.swingDur = self.swingT; }

    const origin = Array.isArray(msg.origin) ? msg.origin.slice(0, 3) : [self.x, self.y + 1.32, self.z];
    const hitPoint = Array.isArray(msg.hitPoint) ? msg.hitPoint.slice(0, 3) : null;

    // 广播开火/挥刀视听效果给其他玩家
    broadcastRoom(room, {
      type: 'shot_fx',
      by: self.id,
      team: self.team,
      weapon,
      melee: !!msg.melee,
      heavy: !!msg.heavy,
      origin,
      hitPoint,
      hitWorld: !!msg.hitWorld,
      hitPlayerId: msg.hitPlayerId || null,
    }, self.id);

    // 权威伤害判定
    const targetId = Number(msg.hitPlayerId);
    if (!targetId || targetId === self.id) return;
    const victim = room.players.get(targetId);
    if (!victim || !victim.alive) return;
    if (room.mode === 'team' && victim.team === self.team) return;

    const maxDmg = MAX_DAMAGE_BY_WEAPON[weapon] || 40;
    const dmg = Math.max(0, Math.min(maxDmg, Number(msg.dmg) || 0));
    if (dmg <= 0) return;

    // 近战距离校验
    if (weapon === 'knife') {
      const dist = Math.hypot(victim.x - self.x, victim.z - self.z);
      if (dist > 3.6) return;
    }

    const head = !!msg.head;
    const backstab = !!msg.backstab;
    victim.hp = Math.max(0, victim.hp - dmg);
    victim.hitT = 0.12;
    const killed = victim.hp <= 0;

    // 命中反馈给攻击者
    client.send({
      type: 'hit_confirm',
      victimId: victim.id,
      victimName: victim.name,
      dmg,
      head,
      melee: weapon === 'knife',
      backstab,
      killed,
    });

    // 受击通知给受害者
    clients.get(victim.id)?.send({
      type: 'damaged',
      by: self.id,
      byName: self.name,
      origin,
      dmg,
      hp: victim.hp,
      killed,
      head,
      melee: weapon === 'knife',
      backstab,
    });

    if (killed) {
      victim.alive = false;
      victim.deathT = 0;
      victim.respawnT = room.mode === 'team' ? 0.8 : 3.0;
      victim.deaths++;
      self.score++;
      if (room.mode === 'team') room.wins[self.team === 1 ? 1 : 0]++;

      broadcastRoom(room, {
        type: 'kill',
        by: self.id,
        byName: self.name,
        victim: victim.id,
        victimName: victim.name,
        weapon,
        head,
        melee: weapon === 'knife',
        backstab,
        scores: { [self.id]: self.score },
      });

      // 阵亡掉落手中枪械
      if (VALID_GUNS.has(victim.weapon)) {
        const drop = {
          id: nextDropId++,
          type: victim.weapon,
          ammo: victim.weapon === 'pistol' ? 8 : (victim.weapon === 'awp' ? 5 : 18),
          reserve: victim.weapon === 'pistol' ? 24 : (victim.weapon === 'awp' ? 15 : 60),
          x: victim.x,
          y: victim.y + 0.9,
          z: victim.z,
          vx: Math.sin(victim.yaw * Math.PI / 180) * 1.4,
          vy: 1.4,
          vz: Math.cos(victim.yaw * Math.PI / 180) * 1.4,
          yaw: victim.yaw,
          ownerId: victim.id,
          pickupCooldown: 0.35,
          life: 30,
          createdAt: Date.now(),
        };
        room.drops.set(drop.id, drop);
        broadcastRoom(room, { type: 'drop_spawn', drop });
      }

      // 胜负判定
      if (room.mode === 'solo' && self.score >= room.targetScore) {
        finishMatch(room, 'SCORE_LIMIT', self.id);
      } else if (room.mode === 'team' && room.wins[self.team === 1 ? 1 : 0] >= room.targetScore) {
        finishMatch(room, 'TEAM_KILLS', self.team === 1 ? 1 : 0);
      } else {
        broadcastRoomState(room);
      }
    }
    return;
  }

  if (msg.type === 'drop') {
    if (!self.alive) return;
    if (!VALID_GUNS.has(msg.weapon)) return;
    if (room.drops.size >= 16) {
      const oldest = room.drops.keys().next().value;
      room.drops.delete(oldest);
      broadcastRoom(room, { type: 'drop_remove', dropId: oldest });
    }
    const drop = {
      id: nextDropId++,
      type: msg.weapon,
      ammo: Math.max(0, Math.min(45, Number(msg.ammo) | 0)),
      reserve: Math.max(0, Math.min(240, Number(msg.reserve) | 0)),
      x: Math.max(-19.8, Math.min(19.8, Number(msg.x) || self.x)),
      y: Math.max(0.05, Math.min(5, Number(msg.y) || self.y + 1.1)),
      z: Math.max(-19.8, Math.min(19.8, Number(msg.z) || self.z)),
      vx: Math.max(-12, Math.min(12, Number(msg.vx) || 0)),
      vy: Math.max(-6, Math.min(8, Number(msg.vy) || 1.4)),
      vz: Math.max(-12, Math.min(12, Number(msg.vz) || 0)),
      yaw: Number(msg.yaw) || self.yaw,
      ownerId: self.id,
      pickupCooldown: 0.85,
      life: 45,
      createdAt: Date.now(),
    };
    room.drops.set(drop.id, drop);
    broadcastRoom(room, { type: 'drop_spawn', drop });
    return;
  }

  if (msg.type === 'pickup') {
    if (!self.alive) return;
    const dropId = Number(msg.dropId);
    const drop = room.drops.get(dropId);
    if (!drop) return;
    room.drops.delete(dropId);
    broadcastRoom(room, { type: 'drop_remove', dropId });
    client.send({ type: 'pickup_ok', drop, swap: !!msg.swap });

    if (msg.swapItem && VALID_GUNS.has(msg.swapItem.type)) {
      const s = msg.swapItem;
      const swapped = {
        id: nextDropId++,
        type: s.type,
        ammo: Math.max(0, Math.min(45, Number(s.ammo) | 0)),
        reserve: Math.max(0, Math.min(240, Number(s.reserve) | 0)),
        x: Math.max(-19.8, Math.min(19.8, Number(s.x) || self.x)),
        y: Math.max(0.05, Math.min(5, Number(s.y) || self.y + 1.0)),
        z: Math.max(-19.8, Math.min(19.8, Number(s.z) || self.z)),
        vx: Math.max(-8, Math.min(8, Number(s.vx) || 0)),
        vy: 1.3,
        vz: Math.max(-8, Math.min(8, Number(s.vz) || 0)),
        yaw: Number(s.yaw) || self.yaw,
        ownerId: self.id,
        pickupCooldown: 0.85,
        life: 45,
        createdAt: Date.now(),
      };
      room.drops.set(swapped.id, swapped);
      broadcastRoom(room, { type: 'drop_spawn', drop: swapped });
    }
  }
}

function checkTeamRoundEnd(room) {
  let has0 = false, has1 = false, alive0 = 0, alive1 = 0;
  for (const p of room.players.values()) {
    if (p.team === 0) { has0 = true; if (p.alive) alive0++; }
    else { has1 = true; if (p.alive) alive1++; }
  }
  if (!has0 || !has1) return; // 单人热身不立即判胜
  if (alive0 === 0 || alive1 === 0) {
    endTeamRound(room, alive0 === alive1 ? null : (alive0 > 0 ? 0 : 1));
  } else {
    broadcastRoomState(room);
  }
}

// ---------------- 20 Hz 权威房间心跳与状态快照 ----------------
const TICK_MS = 50;
setInterval(() => {
  const dt = TICK_MS / 1000;
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.phase !== 'PLAYING') continue;

    if (room.roundBreak > 0) {
      room.roundBreak = Math.max(0, room.roundBreak - dt);
      for (const p of room.players.values()) {
        if (!p.alive) p.deathT += dt;
      }
      if (room.roundBreak <= 0) {
        room.round++;
        startRound(room);
        continue;
      }
    } else {
      room.elapsed += dt;
      for (const p of room.players.values()) {
        p.muzzleT = Math.max(0, p.muzzleT - dt);
        p.hitT = Math.max(0, p.hitT - dt);
        if (p.swingT > 0) p.swingT = Math.max(0, p.swingT - dt);
        if (!p.alive) {
          p.deathT += dt;
          if ((room.mode === 'solo' || room.mode === 'team') && p.respawnT > 0) {
            p.respawnT -= dt;
            if (p.respawnT <= 0) {
              let sp;
              if (room.mode === 'team') {
                const list = TEAM_SPAWNS[p.team === 1 ? 1 : 0];
                const base = list[Math.floor(Math.random() * list.length)];
                sp = { id: base.id, x: base.x, y: groundY(base.x, base.z), z: base.z, yaw: base.yaw, pitch: 0 };
              } else {
                const others = [...room.players.values()].filter(x => x.id !== p.id && x.alive);
                sp = pickSoloSpawn(others, p.lastSpawnId);
              }
              spawnPlayer(room, p, sp);
              clients.get(p.id)?.send({ type: 'respawn', spawn: sp });
              broadcastRoomState(room);
            }
          }
        }
      }

      // 清理过期地面武器
      for (const [did, d] of room.drops) {
        if ((now - d.createdAt) / 1000 >= d.life) {
          room.drops.delete(did);
          broadcastRoom(room, { type: 'drop_remove', dropId: did });
        }
      }

      // 计时到期
      if (room.elapsed >= room.duration) {
        if (room.mode === 'solo') {
          finishMatch(room, 'TIMEOUT', null);
          continue;
        } else {
          finishMatch(room, 'TIMEOUT', room.wins[0] === room.wins[1] ? null : (room.wins[0] > room.wins[1] ? 0 : 1));
          continue;
        }
      }
    }

    // 广播精简位置与动作快照
    const snap = [];
    for (const p of room.players.values()) {
      snap.push({
        id: p.id, name: p.name, team: p.team, charId: p.charId || 'glados', score: p.score, deaths: p.deaths,
        hp: p.hp, alive: p.alive, rtt: p.rtt,
        x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3),
        yaw: +p.yaw.toFixed(2), pitch: +p.pitch.toFixed(3),
        speed: +p.speed.toFixed(2), stride: +p.stride.toFixed(3),
        onGround: p.onGround, crouching: p.crouching,
        weapon: p.weapon, reloading: p.reloading, reloadLeft: +p.reloadLeft.toFixed(2),
        muzzleT: +p.muzzleT.toFixed(3), hitT: +p.hitT.toFixed(3), deathT: +p.deathT.toFixed(2),
        swingT: +p.swingT.toFixed(3), swingDur: p.swingDur, jumpLandedT: +p.jumpLandedT.toFixed(3),
      });
    }
    broadcastRoom(room, {
      type: 'snapshot',
      elapsed: +room.elapsed.toFixed(2),
      roundBreak: +room.roundBreak.toFixed(2),
      players: snap,
    });
  }
}, TICK_MS);

// 15 秒 WebSocket 心跳保活
setInterval(() => {
  for (const c of clients.values()) {
    if (!c.alivePong) { c.close(); continue; }
    c.alivePong = false;
    c.ping();
  }
}, 15000);

// ---------------- HTTP + WebSocket 同端口服务器 ----------------
const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/api/lan') {
    const body = JSON.stringify({
      ok: true,
      port: PORT,
      ips: getLanIPs(),
      rooms: [...rooms.values()].map(roomSummary),
    });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    }).end(body);
    return;
  }
  if (url.pathname === '/viviland_map.js') {
    try {
      const js = fs.readFileSync(VIVILAND_JS);
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      }).end(js);
    } catch (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('viviland_map.js missing');
    }
    return;
  }
  if (url.pathname === '/jsnu_map.js') {
    try {
      const js = fs.readFileSync(JSNU_JS);
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      }).end(js);
    } catch (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('jsnu_map.js missing');
    }
    return;
  }
  if (url.pathname === '/' || url.pathname === '/game.html') {
    try {
      const html = fs.readFileSync(GAME_HTML);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      }).end(html);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('无法读取 game.html: ' + err.message);
    }
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found');
});

server.on('upgrade', (req, socket) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );
  const client = new WsClient(socket, nextClientId++);
  clients.set(client.id, client);
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLanIPs();
  console.log('\n=== 雨夜听雨园 · 局域网联机服务端已启动 ===');
  console.log(`本机访问:  http://127.0.0.1:${PORT}/game.html`);
  if (ips.length) {
    for (const ip of ips) console.log(`局域网访问: http://${ip}:${PORT}/game.html`);
  } else {
    console.log('未检测到局域网 IPv4 地址（仅本机回环可用）');
  }
  console.log(`WebSocket: ws://<局域网IP>:${PORT}/ws`);
  console.log('同 Wi-Fi / 局域网内的玩家在浏览器打开上述链接，点击「局域网联机」即可开黑。\n');
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const c of clients.values()) c.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
  });
}
