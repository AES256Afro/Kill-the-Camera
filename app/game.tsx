"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Mode = "lobby" | "playing" | "dead" | "won";
type Mob = { x: number; y: number; vx: number; vy: number; hp: number; r: number; kind: number; attack: number };
type Bomb = { x: number; y: number; fuse: number };
type Debris = { x: number; y: number; vx: number; vy: number; life: number; color: string };
type Shot = { x: number; y: number; vx: number; vy: number; life: number };
type Pickup = { x: number; y: number; kind: "scrap" | "med"; life: number };
type Block = { x: number; y: number; w: number; h: number; hp: number };
type Hazard = { x: number; y: number; r: number; phase: number; kind: "acid" | "gas"; active: boolean };

const SYSTEM_LINES = [
  "Momentum registered. The audience does enjoy blunt-force accounting.",
  "Your survival odds have been revised from insulting to merely embarrassing.",
  "A clean kill? In this economy? Try making a mess.",
  "Viewer retention is falling. Bleed creatively.",
  "That wall was load-bearing. This is now everybody's problem.",
  "The sponsors have noticed you. Condolences.",
];

function roomCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
}

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef(0);
  const inputRef = useRef({ keys: new Set<string>(), x: 0, y: 0, hit: false, bomb: false, dash: false, craft: false });
  const worldRef = useRef({ mobs: [] as Mob[], bombs: [] as Bomb[], debris: [] as Debris[], shots: [] as Shot[], pickups: [] as Pickup[], blocks: [] as Block[], hazards: [] as Hazard[], player: { x: 400, y: 300, hp: 100 }, score: 0, ratings: 34, kills: 0, time: 90, last: 0, spawn: 0, swing: 0, dash: 0, bombStock: 3, scrap: 0, bossSpawned: false, layout: "" });
  const [mode, setMode] = useState<Mode>("lobby");
  const [name, setName] = useState("UNCLAIMED ASSET");
  const [room, setRoom] = useState("");
  const [hud, setHud] = useState({ hp: 100, ratings: 34, score: 0, kills: 0, time: 90, bombs: 3, scrap: 0, threats: 0, bossHp: 0, layout: "" });
  const [ai, setAi] = useState("Sign the waiver. It is decorative.");
  const [feed, setFeed] = useState<string[]>(["CHANNEL 0: Intake signal acquired.", "SPONSOR POOL: No active interest."]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const incoming = new URLSearchParams(location.search).get("room");
    if (incoming) setRoom(incoming.toUpperCase().slice(0, 6));
  }, []);

  const resetWorld = useCallback(() => {
    const w = worldRef.current;
    Object.assign(w, { mobs: [], bombs: [], debris: [], shots: [], pickups: [], blocks: [], hazards: [], player: { x: 400, y: 300, hp: 100 }, score: 0, ratings: 34, kills: 0, time: 90, last: 0, spawn: 0, swing: 0, dash: 0, bombStock: 3, scrap: 0, bossSpawned: false, layout: "" });
    setHud({ hp: 100, ratings: 34, score: 0, kills: 0, time: 90, bombs: 3, scrap: 0, threats: 0, bossHp: 0, layout: "" });
  }, []);

  const begin = useCallback((create = false) => {
    const nextRoom = create ? roomCode() : room || roomCode();
    setRoom(nextRoom);
    history.replaceState({}, "", `?room=${nextRoom}`);
    resetWorld();
    setMode("playing");
    setAi(`Crawler ${name || "UNNAMED"}, your feed is live. Try to die within frame.`);
    setFeed([`ROOM ${nextRoom}: Broadcast uplink locked.`, `${name || "UNNAMED"} entered Floor 1.`, "STAIR ACCESS: Survive the qualifier."]);
  }, [name, resetWorld, room]);

  const shareRoom = useCallback(async () => {
    const code = room || roomCode();
    if (!room) setRoom(code);
    const url = `${location.origin}${location.pathname}?room=${code}`;
    const text = `Jump into my Kill the Camera run. Room ${code}`;
    try {
      if (navigator.share) await navigator.share({ title: "Kill the Camera", text, url });
      else await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* share cancelled */ }
  }, [room]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      inputRef.current.keys.add(e.key.toLowerCase());
      if (e.code === "Space") { e.preventDefault(); inputRef.current.dash = true; }
      if (e.key.toLowerCase() === "q") inputRef.current.bomb = true;
      if (e.key.toLowerCase() === "e") inputRef.current.craft = true;
    };
    const up = (e: KeyboardEvent) => inputRef.current.keys.delete(e.key.toLowerCase());
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); };
  }, []);

  useEffect(() => {
    if (mode !== "playing") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = worldRef.current;

    function size() {
      const dpr = Math.min(devicePixelRatio, 2);
      const rect = canvas!.getBoundingClientRect();
      canvas!.width = rect.width * dpr;
      canvas!.height = rect.height * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      return rect;
    }
    let rect = size();
    const resize = () => { rect = size(); };
    addEventListener("resize", resize);
    const mouse = (e: MouseEvent) => { inputRef.current.x = e.clientX - rect.left; inputRef.current.y = e.clientY - rect.top; };
    const hit = () => { inputRef.current.hit = true; };
    canvas.addEventListener("mousemove", mouse);
    canvas.addEventListener("mousedown", hit);

    const burst = (x: number, y: number, color: string, count = 10) => {
      for (let i = 0; i < count; i++) w.debris.push({ x, y, vx: (Math.random() - .5) * 260, vy: (Math.random() - .5) * 260, life: .4 + Math.random() * .6, color });
    };
    const circleBlock = (x: number, y: number, r: number, block: Block) => {
      const nx = Math.max(block.x, Math.min(x, block.x + block.w));
      const ny = Math.max(block.y, Math.min(y, block.y + block.h));
      return Math.hypot(x - nx, y - ny) < r;
    };
    const blocked = (x: number, y: number, r: number) => w.blocks.some(block => block.hp > 0 && circleBlock(x, y, r, block));
    const moveCircle = (body: { x: number; y: number }, vx: number, vy: number, r: number, dt: number, W: number, H: number) => {
      const nx = Math.max(r + 12, Math.min(W - r - 12, body.x + vx * dt));
      if (!blocked(nx, body.y, r)) body.x = nx;
      const ny = Math.max(r + 12, Math.min(H - r - 12, body.y + vy * dt));
      if (!blocked(body.x, ny, r)) body.y = ny;
    };

    const loop = (now: number) => {
      const dt = Math.min((now - (w.last || now)) / 1000, .035);
      w.last = now;
      const W = rect.width, H = rect.height;
      if (!w.blocks.length) {
        const layouts = [
          {
            name: "PROCESSING YARD",
            blocks: [[.2,.26,130,28],[.58,.64,190,30],[.74,.18,30,145],[.38,.46,38,100]],
            hazards: [[.48,.22,58,"gas"],[.81,.76,68,"acid"]],
          },
          {
            name: "BROKEN CONCOURSE",
            blocks: [[.1,.48,180,30],[.62,.25,170,30],[.46,.58,30,150],[.78,.68,120,26]],
            hazards: [[.29,.22,66,"acid"],[.68,.52,62,"gas"],[.88,.34,48,"gas"]],
          },
          {
            name: "WASTE INTAKE",
            blocks: [[.18,.2,32,170],[.32,.7,220,28],[.63,.38,32,150],[.76,.18,145,26]],
            hazards: [[.47,.32,72,"acid"],[.82,.74,62,"gas"]],
          },
        ] as const;
        const layout = layouts[Math.floor(Math.random() * layouts.length)];
        w.layout = layout.name;
        w.blocks = layout.blocks.map(([x,y,width,height]) => ({ x: W*x, y: H*y, w: width, h: height, hp: 170 + Math.random()*60 }));
        w.hazards = layout.hazards.map(([x,y,r,kind]) => ({ x: W*x, y: H*y, r, kind, phase: Math.random()*4, active: true }));
        w.player.x = W * .5; w.player.y = H * .82;
        setFeed(f => [`ARENA ASSIGNED: ${layout.name}. Structural warranty expired.`, ...f].slice(0, 5));
      }
      const inp = inputRef.current;
      let dx = Number(inp.keys.has("d") || inp.keys.has("arrowright")) - Number(inp.keys.has("a") || inp.keys.has("arrowleft"));
      let dy = Number(inp.keys.has("s") || inp.keys.has("arrowdown")) - Number(inp.keys.has("w") || inp.keys.has("arrowup"));
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      w.dash = Math.max(0, w.dash - dt);
      const speed = w.dash > 0 ? 530 : 220;
      if (inp.dash && w.dash <= 0) { w.dash = .18; inp.dash = false; burst(w.player.x, w.player.y, "#f4d20b", 7); }
      moveCircle(w.player, dx * speed, dy * speed, 14, dt, W, H);

      w.swing = Math.max(0, w.swing - dt);
      if (inp.hit && w.swing <= 0) {
        w.swing = .28; inp.hit = false;
        const ax = inp.x - w.player.x, ay = inp.y - w.player.y, al = Math.hypot(ax, ay) || 1;
        for (const m of w.mobs) {
          const mx = m.x - w.player.x, my = m.y - w.player.y;
          if (Math.hypot(mx, my) < 88 && (mx * ax + my * ay) / (Math.hypot(mx, my) * al || 1) > .25) {
            m.hp -= 44; m.vx += ax / al * 410; m.vy += ay / al * 410; burst(m.x, m.y, "#e1261c", 6);
          }
        }
      }
      if (inp.bomb) {
        inp.bomb = false;
        if (w.bombStock > 0 && w.bombs.length < 2) {
          w.bombStock--; w.bombs.push({ x: w.player.x, y: w.player.y, fuse: 1.25 });
        } else if (w.bombStock <= 0) {
          setAi("Explosives inventory: zero. Perhaps scavenge before pressing the button harder.");
        }
      }
      if (inp.craft) {
        inp.craft = false;
        if (w.scrap >= 3) {
          w.scrap -= 3; w.bombStock++; w.score += 50;
          setFeed(f => ["FIELD CRAFT: Scrap bomb assembled. Warranty void.", ...f].slice(0, 5));
        } else {
          setAi(`Crafting denied. ${3 - w.scrap} more scrap required. The floor is literally covered in trash.`);
        }
      }

      w.time -= dt;
      w.spawn -= dt;
      if (w.time <= 30 && !w.bossSpawned) {
        w.bossSpawned = true;
        w.mobs.push({ x: W * .5, y: 38, vx: 0, vy: 0, hp: 680, r: 38, kind: 3, attack: 1.2 });
        w.ratings = Math.min(100, w.ratings + 18);
        setAi("GUARDIAN RELEASED: The Compliance Engine would like to discuss your unauthorized survival.");
        setFeed(f => ["STAIR LOCK: GUARDIAN SIGNATURE DETECTED.", "BOSS FEED: COMPLIANCE ENGINE ONLINE.", ...f].slice(0, 5));
      }
      if (w.spawn <= 0 && (!w.bossSpawned || w.mobs.filter(m => m.kind !== 3).length < 3)) {
        const side = Math.floor(Math.random() * 4);
        const pos = side % 2 ? { x: Math.random() * W, y: side === 1 ? -20 : H + 20 } : { x: side === 0 ? -20 : W + 20, y: Math.random() * H };
        const kind = Math.floor(Math.random() * 3);
        const baseHp = kind === 0 ? 42 : kind === 1 ? 125 : 62;
        const radius = kind === 0 ? 13 : kind === 1 ? 23 : 16;
        w.mobs.push({ ...pos, vx: 0, vy: 0, hp: baseHp + w.kills * 1.4, r: radius, kind, attack: .5 + Math.random() });
        w.spawn = w.bossSpawned ? 2.4 : Math.max(.48, 1.25 - w.kills * .016);
      }

      for (const b of w.bombs) {
        b.fuse -= dt;
        if (b.fuse <= 0) {
          burst(b.x, b.y, "#f4d20b", 34);
          for (const m of w.mobs) if (Math.hypot(m.x - b.x, m.y - b.y) < 150) m.hp -= 120;
          for (const block of w.blocks) {
            const cx = block.x + block.w / 2, cy = block.y + block.h / 2;
            if (Math.hypot(cx - b.x, cy - b.y) < 170) block.hp -= 115;
            if (block.hp <= 0) burst(cx, cy, "#777b73", 24);
          }
          for (const hazard of w.hazards) {
            if (hazard.active && hazard.kind === "gas" && Math.hypot(hazard.x - b.x, hazard.y - b.y) < hazard.r + 105) {
              hazard.active = false;
              burst(hazard.x, hazard.y, "#ef6c19", 48);
              for (const m of w.mobs) if (Math.hypot(m.x - hazard.x, m.y - hazard.y) < hazard.r + 145) m.hp -= 190;
              if (Math.hypot(w.player.x - hazard.x, w.player.y - hazard.y) < hazard.r + 95 && w.dash <= 0) w.player.hp -= 38;
              w.score += 300; w.ratings = Math.min(100, w.ratings + 16);
              setFeed(f => ["ENVIRONMENTAL CHAIN: Gas pocket ignited. Viewers approve.", ...f].slice(0, 5));
            }
          }
          if (Math.hypot(w.player.x - b.x, w.player.y - b.y) < 105 && w.dash <= 0) w.player.hp -= 28;
          w.ratings = Math.min(100, w.ratings + 11);
        }
      }
      w.bombs = w.bombs.filter(b => b.fuse > 0);

      for (const m of w.mobs) {
        const mx = w.player.x - m.x, my = w.player.y - m.y, ml = Math.hypot(mx, my) || 1;
        m.attack -= dt;
        if (m.kind === 3) {
          m.vx += mx / ml * 300 * dt; m.vy += my / ml * 300 * dt;
          if (m.attack <= 0) {
            for (let i = 0; i < 8; i++) {
              const angle = Math.PI * 2 * i / 8 + now / 1400;
              w.shots.push({ x: m.x, y: m.y, vx: Math.cos(angle) * 235, vy: Math.sin(angle) * 235, life: 2.6 });
            }
            m.attack = 1.85;
            burst(m.x, m.y, "#e1261c", 8);
          }
        } else if (m.kind === 2 && ml < 430 && ml > 170) {
          m.vx -= mx / ml * 180 * dt; m.vy -= my / ml * 180 * dt;
          if (m.attack <= 0) {
            w.shots.push({ x: m.x, y: m.y, vx: mx / ml * 285, vy: my / ml * 285, life: 2.2 });
            m.attack = 1.55;
          }
        } else {
          const force = m.kind === 0 ? 790 : m.kind === 1 ? 360 : 430;
          m.vx += mx / ml * force * dt; m.vy += my / ml * force * dt;
        }
        m.vx *= .94; m.vy *= .94;
        moveCircle(m, m.vx, m.vy, m.r, dt, W, H);
        if (ml < m.r + 17 && w.dash <= 0) {
          w.player.hp -= (m.kind === 3 ? 48 : m.kind === 1 ? 34 : 18) * dt;
          w.ratings = Math.min(100, w.ratings + 4 * dt);
        }
      }
      for (const shot of w.shots) {
        shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.life -= dt;
        if (blocked(shot.x, shot.y, 4)) shot.life = 0;
        if (Math.hypot(shot.x - w.player.x, shot.y - w.player.y) < 18 && w.dash <= 0) {
          w.player.hp -= 12; shot.life = 0; burst(shot.x, shot.y, "#e1261c", 5);
        }
      }
      w.shots = w.shots.filter(shot => shot.life > 0 && shot.x > 0 && shot.y > 0 && shot.x < W && shot.y < H);

      for (const hazard of w.hazards) {
        if (!hazard.active) continue;
        hazard.phase += dt;
        if (Math.hypot(w.player.x - hazard.x, w.player.y - hazard.y) < hazard.r && w.dash <= 0) w.player.hp -= (hazard.kind === "acid" ? 10 : 5) * dt;
        for (const m of w.mobs) if (Math.hypot(m.x - hazard.x, m.y - hazard.y) < hazard.r) m.hp -= (hazard.kind === "acid" ? 7 : 3) * dt;
      }
      const dead = w.mobs.filter(m => m.hp <= 0);
      if (dead.length) {
        dead.forEach(m => {
          burst(m.x, m.y, "#971a16", 13);
          if (m.kind === 3) {
            w.score += 2500; w.ratings = 100;
            setAi("Guardian asset destroyed. Legal has asked me to describe this as scheduled maintenance.");
            setFeed(f => ["GUARDIAN DOWN: Stair authorization pending timer clearance.", ...f].slice(0, 5));
          }
          if (Math.random() < (m.kind === 3 ? 1 : .62)) w.pickups.push({ x: m.x, y: m.y, kind: "scrap", life: 16 });
          if (Math.random() < .1) w.pickups.push({ x: m.x + 8, y: m.y, kind: "med", life: 13 });
        });
        w.kills += dead.length; w.score += dead.length * 125; w.ratings = Math.min(100, w.ratings + dead.length * 4.5);
        if (w.kills % 4 === 0) {
          setAi(SYSTEM_LINES[Math.floor(Math.random() * SYSTEM_LINES.length)]);
          setFeed(f => [`+${dead.length * 125} IMPACT SCORE: Audience response positive.`, ...f].slice(0, 5));
        }
      }
      w.mobs = w.mobs.filter(m => m.hp > 0);
      for (const pickup of w.pickups) {
        pickup.life -= dt;
        if (Math.hypot(pickup.x - w.player.x, pickup.y - w.player.y) < 28) {
          if (pickup.kind === "scrap") { w.scrap++; w.score += 20; }
          else { w.player.hp = Math.min(100, w.player.hp + 18); }
          pickup.life = 0; burst(pickup.x, pickup.y, pickup.kind === "scrap" ? "#f4d20b" : "#d8e9dc", 5);
        }
      }
      w.pickups = w.pickups.filter(pickup => pickup.life > 0);
      w.ratings = Math.max(0, w.ratings - 1.8 * dt);
      for (const d of w.debris) { d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= .95; d.vy *= .95; d.life -= dt; }
      w.debris = w.debris.filter(d => d.life > 0);

      ctx.fillStyle = "#0c0e0d"; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#1d211e"; ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 58) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 58) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      for (const hazard of w.hazards) {
        if (!hazard.active) continue;
        const glow = .5 + Math.sin(hazard.phase * 2.4) * .12;
        ctx.globalAlpha = glow; ctx.fillStyle = hazard.kind === "gas" ? "#8c6a19" : "#5d6b19";
        ctx.beginPath(); ctx.arc(hazard.x, hazard.y, hazard.r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = .55; ctx.strokeStyle = hazard.kind === "gas" ? "#ef9b24" : "#b7c832"; ctx.setLineDash([5, 9]);
        ctx.beginPath(); ctx.arc(hazard.x, hazard.y, hazard.r - 7, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "#ece7da"; ctx.font = "9px monospace"; ctx.fillText(hazard.kind === "gas" ? "VOLATILE GAS" : "CORROSIVE", hazard.x - 32, hazard.y + 3);
        ctx.globalAlpha = 1;
      }
      for (const block of w.blocks) {
        if (block.hp <= 0) continue;
        ctx.fillStyle = block.hp < 90 ? "#343633" : "#202321";
        ctx.fillRect(block.x, block.y, block.w, block.h);
        ctx.strokeStyle = block.hp < 90 ? "#e1261c" : "#535750"; ctx.strokeRect(block.x, block.y, block.w, block.h);
        ctx.fillStyle = "#f4d20b"; ctx.fillRect(block.x + 5, block.y + 5, Math.min(block.w - 10, 24), 3);
      }
      ctx.strokeStyle = "#766b16"; ctx.setLineDash([9, 8]); ctx.strokeRect(11, 11, W - 22, H - 22); ctx.setLineDash([]);

      for (const pickup of w.pickups) {
        ctx.save(); ctx.translate(pickup.x, pickup.y); ctx.rotate(now / 450);
        ctx.fillStyle = pickup.kind === "scrap" ? "#f4d20b" : "#d8e9dc";
        ctx.fillRect(-6, -6, 12, 12); ctx.restore();
      }
      for (const shot of w.shots) {
        ctx.fillStyle = "#e1261c"; ctx.shadowColor = "#e1261c"; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(shot.x, shot.y, 4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      }
      for (const b of w.bombs) {
        ctx.fillStyle = b.fuse % .25 < .12 ? "#f4d20b" : "#5b5315"; ctx.beginPath(); ctx.arc(b.x, b.y, 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#f4d20b55"; ctx.beginPath(); ctx.arc(b.x, b.y, 150 * (1 - b.fuse / 1.25), 0, Math.PI * 2); ctx.stroke();
      }
      for (const d of w.debris) { ctx.globalAlpha = Math.max(0, d.life); ctx.fillStyle = d.color; ctx.fillRect(d.x, d.y, 3, 3); } ctx.globalAlpha = 1;
      for (const m of w.mobs) {
        ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(Math.atan2(m.vy, m.vx));
        ctx.fillStyle = m.kind === 0 ? "#b7b2a4" : m.kind === 1 ? "#7e342d" : m.kind === 2 ? "#8c7e28" : "#b51e19";
        ctx.beginPath(); ctx.moveTo(m.r, 0); ctx.lineTo(-m.r, m.r*.75); ctx.lineTo(-m.r*.7, -m.r*.8); ctx.closePath(); ctx.fill();
        if (m.kind === 3) {
          ctx.strokeStyle = "#f4d20b"; ctx.lineWidth = 4; ctx.stroke();
          ctx.fillStyle = "#080909"; ctx.fillRect(-25, -m.r - 14, 50, 5);
          ctx.fillStyle = "#e1261c"; ctx.fillRect(-25, -m.r - 14, 50 * Math.max(0, m.hp / 680), 5);
        }
        ctx.fillStyle = "#f4d20b"; ctx.fillRect(2, -5, m.kind === 3 ? 9 : 4, m.kind === 3 ? 5 : 3); ctx.restore();
      }
      const angle = Math.atan2(inp.y - w.player.y, inp.x - w.player.x);
      ctx.save(); ctx.translate(w.player.x, w.player.y); ctx.rotate(angle);
      ctx.fillStyle = w.dash > 0 ? "#f4d20b" : "#e9e4d7"; ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = "#2d312e"; ctx.fillRect(-8, -8, 23, 16);
      ctx.strokeStyle = "#e9e4d7"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(w.swing > 0 ? 60 : 39, w.swing > 0 ? -22 : 0); ctx.stroke(); ctx.restore();

      if (Math.floor(now / 120) % 2 === 0) { ctx.fillStyle = "#e1261c"; ctx.fillRect(W - 58, 19, 8, 8); ctx.fillStyle = "#d8d4ca"; ctx.font = "9px monospace"; ctx.fillText("CAM 04", W - 45, 27); }

      const guardian = w.mobs.find(m => m.kind === 3);
      setHud({ hp: Math.max(0, Math.round(w.player.hp)), ratings: Math.round(w.ratings), score: w.score, kills: w.kills, time: Math.max(0, Math.ceil(w.time)), bombs: w.bombStock, scrap: w.scrap, threats: w.mobs.length, bossHp: guardian ? Math.max(0, Math.round(guardian.hp / 680 * 100)) : 0, layout: w.layout });
      if (w.player.hp <= 0) { setMode("dead"); setAi("Contract terminated. Viewer poll indicates mild disappointment."); return; }
      if (w.time <= 0 && !guardian) { setMode("won"); setAi("Floor cleared. You remain legally alive pending audit."); return; }
      if (w.time <= 0) w.time = 0;
      frameRef.current = requestAnimationFrame(loop);
    };
    frameRef.current = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frameRef.current); removeEventListener("resize", resize);
      canvas.removeEventListener("mousemove", mouse); canvas.removeEventListener("mousedown", hit);
    };
  }, [mode]);

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand">KILL <span>THE CAMERA</span></div>
        <div className="live"><span>Galactic feed online</span> Live</div>
      </header>
      <div className="layout">
        <section className="stage" aria-label="Combat arena">
          <canvas ref={canvasRef} />
          <div className="scanlines" />
          <div className="hud">
            <div className="hud-top">
              <div className="stat health-wrap">Crawler integrity <strong>{hud.hp}%</strong><div className="bar"><i style={{ width: `${hud.hp}%` }} /></div></div>
              <div className="stat">Floor 01 / 18<strong>{String(Math.floor(hud.time / 60)).padStart(2,"0")}:{String(hud.time % 60).padStart(2,"0")}</strong></div>
            </div>
            <div className="objective">{hud.bossHp > 0 ? <><b>GUARDIAN: COMPLIANCE ENGINE {hud.bossHp}%</b> // destroy to unlock stairs</> : <>Arena: <b>{hud.layout || "ASSIGNING"}</b> // {hud.threats} threats // {hud.scrap}/3 scrap</>}</div>
            <div className="controls"><span className="key"><b>WASD</b> Move</span><span className="key"><b>Click</b> Pipe swing</span><span className="key"><b>Space</b> Dash</span><span className="key"><b>Q</b> Bomb ({hud.bombs})</span><span className="key"><b>E</b> Craft at 3 scrap</span></div>
          </div>

          {mode === "lobby" && (
            <div className="lobby">
              <div className="card">
                <div className="warning">Mandatory crawler intake // Floor 01 closes soon</div>
                <div className="card-body">
                  <div className="eyebrow">You are already on camera</div>
                  <h1>Enter<br />the show.</h1>
                  <p className="lede">Survive a televised kill box with a pipe, two bad ideas, and an audience that punishes boring people.</p>
                  <label className="field-label" htmlFor="callsign">Broadcast callsign</label>
                  <input id="callsign" className="field" maxLength={22} value={name} onChange={e => setName(e.target.value)} />
                  <div className="actions"><button className="btn primary" onClick={() => begin(true)}>Create a run</button><button className="btn" onClick={shareRoom}>{copied ? "Invite ready" : "Invite via Discord"}</button></div>
                  <label className="field-label" htmlFor="room">Or join a crew room</label>
                  <div className="roomline"><input id="room" className="field" placeholder="6-digit room code" maxLength={6} value={room} onChange={e => setRoom(e.target.value.toUpperCase())} /><button className="btn" onClick={() => begin(false)}>Jump in</button></div>
                  <p className="discord-note"><strong>DISCORD READY:</strong> Shared room links open directly to this intake screen, including inside Discord&apos;s browser. Live cross-device crew sync is the next network milestone.</p>
                </div>
              </div>
            </div>
          )}

          {(mode === "dead" || mode === "won") && (
            <div className="lobby">
              <div className="card death">
                <div className="warning">{mode === "won" ? "Floor access granted" : "Crawler signal terminated"}</div>
                <div className="card-body">
                  <div className="eyebrow">Post-floor broadcast summary</div>
                  <h1>{mode === "won" ? "Still alive." : "Great content."}</h1>
                  <p className="lede">{hud.kills} kills. {hud.score} impact score. Peak audience approval: {hud.ratings}%.</p>
                  <div className="actions"><button className="btn primary" onClick={() => begin(false)}>Run it again</button><button className="btn" onClick={() => setMode("lobby")}>Return to intake</button></div>
                </div>
              </div>
            </div>
          )}
        </section>

        <aside className="rail">
          <section className="panel">
            <div className="panel-title">Audience approval</div>
            <div className="ai"><div className="bar ratings"><i style={{ width: `${hud.ratings}%` }} /></div><b style={{marginTop:12}}>{hud.ratings}% // {hud.ratings > 65 ? "Sponsor interest" : hud.ratings > 30 ? "Marginally watchable" : "Bored and vindictive"}</b></div>
          </section>
          <section className="panel">
            <div className="panel-title">System AI // Direct channel</div>
            <div className="ai"><b>Administrative notice</b>{ai}</div>
          </section>
          <section className="panel">
            <div className="panel-title">Broadcast event feed</div>
            <div className="feed">{feed.map((f, i) => <div className="feed-item" key={`${f}-${i}`}><strong>{i === 0 ? "NOW " : ""}</strong>{f}</div>)}</div>
          </section>
          <section className="panel">
            <div className="panel-title">Improvised loadout</div>
            <div className="loadout">
              <div className="slot hot">Main hand<b>Lead pipe</b></div>
              <div className="slot hot">Utility<b>Scrap bomb x{hud.bombs}</b></div>
              <div className="slot">Armor<b>Street clothes</b></div>
              <div className="slot">Salvage<b>Scrap x{hud.scrap}</b></div>
              <div className="slot">Crew room<b>{room || "OFFLINE"}</b></div>
            </div>
          </section>
          {mode === "playing" && <button className="share" onClick={shareRoom}>{copied ? "Invite copied" : "Invite crew via Discord"}</button>}
        </aside>
      </div>
    </main>
  );
}
