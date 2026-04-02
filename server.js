const express = require('express');
const { WebSocketServer } = require('ws');
const http = require('http');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(express.static(path.join(__dirname, 'public')));

// --- Game constants ---
const W = 900, H = 600;
const FIELD = { left: 40, right: 860, top: 30, bottom: 570 };
const GOAL_H = 120, GOAL_W = 16;
const goalTop = H / 2 - GOAL_H / 2;
const goalBot = H / 2 + GOAL_H / 2;
const PLAYER_R = 16, BALL_R = 11;
const FRICTION = 0.985;
const WIN_SCORE = 5;
const TICK = 1000 / 60;

// --- Rooms ---
const rooms = new Map();

function createRoom(id) {
  return {
    id,
    players: [],
    inputs: { 0: {}, 1: {} },
    state: null,
    interval: null,
    countdown: 180,
    goalTimer: 0,
    goalTeam: -1,
    phase: 'waiting', // waiting, countdown, playing, goal, gameover
    score: [0, 0],
  };
}

function initialState() {
  return {
    p1: { x: W * 0.25, y: H / 2, vx: 0, vy: 0 },
    p2: { x: W * 0.75, y: H / 2, vx: 0, vy: 0 },
    ball: { x: W / 2, y: H / 2, vx: (Math.random() > 0.5 ? 1 : -1) * 2, vy: (Math.random() - 0.5) * 2 },
  };
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function tickRoom(room) {
  const { state, inputs, score } = room;
  if (!state) return;

  if (room.phase === 'countdown') {
    room.countdown--;
    if (room.countdown <= 0) room.phase = 'playing';
    broadcast(room, { type: 'state', phase: room.phase, countdown: Math.ceil(room.countdown / 60), state, score, goalTeam: room.goalTeam });
    return;
  }

  if (room.phase === 'goal') {
    room.goalTimer--;
    if (room.goalTimer <= 0) {
      room.state = initialState();
      room.countdown = 120;
      room.phase = 'countdown';
    }
    broadcast(room, { type: 'state', phase: room.phase, state, score, goalTeam: room.goalTeam });
    return;
  }

  if (room.phase === 'gameover') {
    broadcast(room, { type: 'state', phase: room.phase, state, score, goalTeam: room.goalTeam });
    return;
  }

  // Playing
  const SPEED = 3.8, KICK = 12;
  const players = [state.p1, state.p2];
  const inp = [inputs[0], inputs[1]];

  players.forEach((p, i) => {
    const ip = inp[i] || {};
    if (ip.up)    p.vy -= SPEED * 0.2;
    if (ip.down)  p.vy += SPEED * 0.2;
    if (ip.left)  p.vx -= SPEED * 0.2;
    if (ip.right) p.vx += SPEED * 0.2;
    p.vx = clamp(p.vx, -SPEED, SPEED);
    p.vy = clamp(p.vy, -SPEED, SPEED);
    if (ip.kick && p.kickCooldown <= 0) {
      const d = dist(p, state.ball);
      if (d < PLAYER_R + BALL_R + 8) {
        const angle = Math.atan2(state.ball.y - p.y, state.ball.x - p.x);
        state.ball.vx += Math.cos(angle) * KICK;
        state.ball.vy += Math.sin(angle) * KICK;
        p.kickCooldown = 20;
      }
    }
    if (p.kickCooldown > 0) p.kickCooldown--;
    p.x += p.vx; p.y += p.vy;
    p.vx *= 0.82; p.vy *= 0.82;
    p.x = clamp(p.x, FIELD.left + PLAYER_R, FIELD.right - PLAYER_R);
    p.y = clamp(p.y, FIELD.top + PLAYER_R, FIELD.bottom - PLAYER_R);
  });

  const b = state.ball;
  b.x += b.vx; b.y += b.vy;
  b.vx *= FRICTION; b.vy *= FRICTION;

  const bL = FIELD.left + BALL_R, bR = FIELD.right - BALL_R;
  const bT = FIELD.top + BALL_R, bBt = FIELD.bottom - BALL_R;

  let goal = -1;
  if (b.x < FIELD.left - GOAL_W && b.y >= goalTop && b.y <= goalBot) goal = 1;
  if (b.x > FIELD.right + GOAL_W && b.y >= goalTop && b.y <= goalBot) goal = 0;

  if (goal >= 0) {
    score[goal]++;
    room.goalTeam = goal;
    room.goalTimer = 150;
    room.phase = score[0] >= WIN_SCORE || score[1] >= WIN_SCORE ? 'gameover' : 'goal';
    broadcast(room, { type: 'state', phase: room.phase, state, score, goalTeam: room.goalTeam });
    return;
  }

  if (b.x < bL) {
    if (b.y >= goalTop && b.y <= goalBot) { /* going in */ }
    else { b.x = bL; b.vx *= -0.7; }
  }
  if (b.x > bR) {
    if (b.y >= goalTop && b.y <= goalBot) { /* going in */ }
    else { b.x = bR; b.vx *= -0.7; }
  }
  if (b.y < bT) { b.y = bT; b.vy *= -0.7; }
  if (b.y > bBt) { b.y = bBt; b.vy *= -0.7; }

  players.forEach(p => {
    const d = dist(p, b);
    const minD = PLAYER_R + BALL_R;
    if (d < minD && d > 0) {
      const angle = Math.atan2(b.y - p.y, b.x - p.x);
      const overlap = minD - d;
      b.x += Math.cos(angle) * overlap;
      b.y += Math.sin(angle) * overlap;
      const spd = Math.hypot(p.vx, p.vy);
      b.vx += Math.cos(angle) * (spd + 0.3);
      b.vy += Math.sin(angle) * (spd + 0.3);
    }
  });

  const pd = dist(state.p1, state.p2);
  if (pd < PLAYER_R * 2 && pd > 0) {
    const angle = Math.atan2(state.p2.y - state.p1.y, state.p2.x - state.p1.x);
    const overlap = PLAYER_R * 2 - pd;
    state.p1.x -= Math.cos(angle) * overlap / 2;
    state.p1.y -= Math.sin(angle) * overlap / 2;
    state.p2.x += Math.cos(angle) * overlap / 2;
    state.p2.y += Math.sin(angle) * overlap / 2;
  }

  broadcast(room, { type: 'state', phase: room.phase, state, score, goalTeam: room.goalTeam });
}

function broadcast(room, msg) {
  const str = JSON.stringify(msg);
  room.players.forEach(ws => { if (ws.readyState === 1) ws.send(str); });
}

function findOrCreateRoom() {
  for (const [, room] of rooms) {
    if (room.players.length < 2 && room.phase === 'waiting') return room;
  }
  const id = Math.random().toString(36).slice(2, 8).toUpperCase();
  const room = createRoom(id);
  rooms.set(id, room);
  return room;
}

wss.on('connection', (ws) => {
  const room = findOrCreateRoom();
  const playerIndex = room.players.length;
  room.players.push(ws);
  ws._room = room;
  ws._playerIndex = playerIndex;

  ws.send(JSON.stringify({ type: 'joined', playerIndex, roomId: room.id }));

  if (room.players.length === 2) {
    room.state = initialState();
    room.state.p1.kickCooldown = 0;
    room.state.p2.kickCooldown = 0;
    room.phase = 'countdown';
    room.countdown = 180;
    room.score = [0, 0];
    room.interval = setInterval(() => tickRoom(room), TICK);
    broadcast(room, { type: 'start', roomId: room.id });
  }

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data);
      if (msg.type === 'input') {
        room.inputs[ws._playerIndex] = msg.keys;
      }
      if (msg.type === 'restart' && room.phase === 'gameover') {
        room.state = initialState();
        room.state.p1.kickCooldown = 0;
        room.state.p2.kickCooldown = 0;
        room.score = [0, 0];
        room.phase = 'countdown';
        room.countdown = 180;
        room.goalTeam = -1;
      }
    } catch {}
  });

  ws.on('close', () => {
    clearInterval(room.interval);
    room.phase = 'waiting';
    room.players = room.players.filter(p => p !== ws);
    if (room.players.length === 0) {
      rooms.delete(room.id);
    } else {
      broadcast(room, { type: 'opponent_left' });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
