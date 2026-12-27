import React, { useEffect, useRef } from 'react';
import type { CameraMode } from '../game/types';

export interface VisorRainOverlayProps {
  active: boolean;
  cameraMode: CameraMode;
  speedKmh: number;
  steerAngle: number;
  rainIntensity: number;
  inSpray: number;
}

interface Drop {
  x: number;
  y: number;
  r: number;
  alpha: number;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  stick: number; // 0 = moving freely, 1 = briefly clinging to visor
  seed: number;
}

const MAX_DROPS_FP = 128;
const MAX_DROPS_EXT = 38;

function spawnDrop(w: number, h: number, isFirstPerson: boolean, inSpray: number): Drop {
  let x: number;
  let y: number;

  if (isFirstPerson) {
    x = Math.random() * w;
    y = Math.random() * h;
  } else {
    // External camera: mostly cling to outer lens frame so center action stays crisp
    const edge = Math.random();
    if (edge < 0.35) {
      x = Math.random() * w * 0.24;
      y = Math.random() * h;
    } else if (edge < 0.7) {
      x = w * (0.76 + Math.random() * 0.24);
      y = Math.random() * h;
    } else if (edge < 0.88) {
      x = Math.random() * w;
      y = Math.random() * h * 0.26;
    } else {
      x = Math.random() * w;
      y = h * (0.72 + Math.random() * 0.28);
    }
  }

  const sprayBoost = 1 + inSpray * 0.45;
  const r = (isFirstPerson ? 1.8 + Math.random() * 4.4 : 2.6 + Math.random() * 5.2) * (Math.random() < 0.16 ? 1.45 : 1);
  const maxLife = (isFirstPerson ? 1.1 + Math.random() * 2.2 : 1.4 + Math.random() * 2.4) / sprayBoost;

  return {
    x,
    y,
    r,
    alpha: 0,
    life: 0,
    maxLife,
    vx: 0,
    vy: 14 + Math.random() * 24,
    stick: Math.random() < 0.32 ? 0.55 + Math.random() * 0.45 : 0,
    seed: Math.random() * Math.PI * 2,
  };
}

export const VisorRainOverlay: React.FC<VisorRainOverlayProps> = ({
  active,
  cameraMode,
  speedKmh,
  steerAngle,
  rainIntensity,
  inSpray,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ cameraMode, speedKmh, steerAngle, rainIntensity, inSpray });

  useEffect(() => {
    propsRef.current = { cameraMode, speedKmh, steerAngle, rainIntensity, inSpray };
  }, [cameraMode, speedKmh, steerAngle, rainIntensity, inSpray]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 1;
    let height = 1;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const drops: Drop[] = [];
    let smoothSpeed = propsRef.current.speedKmh;
    let smoothSteer = propsRef.current.steerAngle;
    let smoothSpray = propsRef.current.inSpray;
    let smoothRain = propsRef.current.rainIntensity;
    let spawnAccum = 0;
    let prevTime = performance.now();
    let rafId = 0;

    // Seed an initial set of drops so rain is immediately visible when entering a wet session
    const initialFp = propsRef.current.cameraMode === 'cockpit' || propsRef.current.cameraMode === 'tcam';
    const seedCount = initialFp ? 46 : 16;
    for (let i = 0; i < seedCount; i++) {
      const d = spawnDrop(width, height, initialFp, propsRef.current.inSpray);
      d.life = Math.random() * d.maxLife * 0.65;
      drops.push(d);
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const p = propsRef.current;
      const isFp = p.cameraMode === 'cockpit' || p.cameraMode === 'tcam';
      const isCockpit = p.cameraMode === 'cockpit';

      // Smooth input telemetry for organic streak motion
      const blend = 1 - Math.exp(-dt * 9);
      smoothSpeed += (Math.max(0, p.speedKmh) - smoothSpeed) * blend;
      smoothSteer += (p.steerAngle - smoothSteer) * blend;
      smoothSpray += (Math.max(0, Math.min(1, p.inSpray)) - smoothSpray) * (1 - Math.exp(-dt * 5.5));
      smoothRain += (Math.max(0.15, Math.min(1.4, p.rainIntensity)) - smoothRain) * (1 - Math.exp(-dt * 2));

      const speedNorm = Math.min(1.25, smoothSpeed / 260);
      const maxDrops = isFp ? MAX_DROPS_FP : MAX_DROPS_EXT;
      const spawnRate =
        (isFp ? (isCockpit ? 44 : 34) : 11) * smoothRain +
        smoothSpray * (isFp ? 58 : 22);

      spawnAccum += spawnRate * dt;
      while (spawnAccum >= 1) {
        spawnAccum -= 1;
        if (drops.length < maxDrops) {
          drops.push(spawnDrop(width, height, isFp, smoothSpray));
        }
      }

      ctx.clearRect(0, 0, width, height);

      // Visor edge moisture & dense slipstream spray veil
      const cx = width * 0.5;
      const cy = isCockpit ? height * 0.44 : height * 0.46;
      const edgeMistStrength = (isFp ? 0.16 * smoothRain : 0.06 * smoothRain) + smoothSpray * (isFp ? 0.34 : 0.16);
      if (edgeMistStrength > 0.02) {
        const outerR = Math.hypot(cx, cy) * 1.04;
        const innerR = outerR * (isFp ? Math.max(0.18, 0.44 - smoothSpray * 0.24) : 0.56);
        const vig = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
        vig.addColorStop(0, 'rgba(182, 200, 218, 0)');
        vig.addColorStop(0.65, `rgba(176, 194, 212, ${(edgeMistStrength * 0.36).toFixed(3)})`);
        vig.addColorStop(1, `rgba(154, 174, 194, ${(edgeMistStrength * 0.85).toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, width, height);
      }

      if (smoothSpray > 0.08) {
        // Translucent forward spray haze when tucked in a rival's wake (clears on step-out)
        const hazeAlpha = Math.min(isFp ? 0.36 : 0.19, smoothSpray * (isFp ? 0.34 : 0.17));
        const sprayGrad = ctx.createRadialGradient(
          cx,
          height * 0.52,
          width * 0.04,
          cx,
          height * 0.52,
          Math.max(width, height) * 0.58,
        );
        sprayGrad.addColorStop(0, `rgba(202, 214, 226, ${hazeAlpha.toFixed(3)})`);
        sprayGrad.addColorStop(0.55, `rgba(182, 196, 212, ${(hazeAlpha * 0.65).toFixed(3)})`);
        sprayGrad.addColorStop(1, 'rgba(164, 180, 198, 0)');
        ctx.fillStyle = sprayGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // Draw & integrate individual raindrops
      const invHalfDiag = 1 / Math.max(1, Math.hypot(cx, cy));
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life += dt;

        // Remove expired or off-screen droplets
        if (
          d.life >= d.maxLife ||
          d.x < -60 ||
          d.x > width + 60 ||
          d.y < -60 ||
          d.y > height + 80
        ) {
          drops.splice(i, 1);
          continue;
        }

        const lifeT = d.life / d.maxLife;
        const fadeIn = Math.min(1, d.life / 0.14);
        const fadeOut = Math.max(0, 1 - Math.max(0, lifeT - 0.62) / 0.38);
        const baseVis = isFp ? (isCockpit ? 0.92 : 0.78) : 0.46;
        d.alpha = fadeIn * fadeOut * baseVis * Math.min(1, 0.55 + smoothRain * 0.45 + smoothSpray * 0.3);

        // Radial airflow vector away from vanishing point + gravity + cornering lateral sweep
        const dx = d.x - cx;
        const dy = d.y - cy;
        const dist = Math.hypot(dx, dy);
        const nx = dist > 1 ? dx / dist : Math.sin(d.seed);
        const ny = dist > 1 ? dy / dist : 1;
        const distNorm = Math.min(1.2, dist * invHalfDiag);

        // Static drops break free once speed rises
        const cling = d.stick * Math.max(0, 1 - speedNorm * 1.15);
        const radialForce = (1 - cling * 0.85) * speedNorm * (isFp ? 430 : 250) * (0.28 + distNorm * 1.1);
        const gravForce = (1 - speedNorm * 0.65) * (isFp ? 95 : 42) * (0.55 + d.r * 0.14);
        // Steering right (negative or positive) sweeps clinging visor beads across the opposite side
        const lateralSweep = -smoothSteer * (210 + speedNorm * 420) * (1 - cling * 0.45);
        const wobble = Math.sin(d.seed + d.life * 9) * (18 * (0.2 + speedNorm));

        const targetVx = nx * radialForce + lateralSweep + wobble;
        const targetVy = ny * radialForce + gravForce;
        const inertia = 1 - Math.exp(-dt * (6.5 + speedNorm * 6));
        d.vx += (targetVx - d.vx) * inertia;
        d.vy += (targetVy - d.vy) * inertia;

        d.x += d.vx * dt;
        d.y += d.vy * dt;

        const velMag = Math.hypot(d.vx, d.vy);
        const streakLen = Math.min(isFp ? 92 : 48, velMag * (0.025 + speedNorm * 0.085));
        const ux = velMag > 0.5 ? d.vx / velMag : 0;
        const uy = velMag > 0.5 ? d.vy / velMag : 1;

        if (streakLen > d.r * 1.6) {
          // High-speed translucent water streak with bright leading bead
          const tailX = d.x - ux * streakLen;
          const tailY = d.y - uy * streakLen;
          const grad = ctx.createLinearGradient(tailX, tailY, d.x, d.y);
          grad.addColorStop(0, `rgba(210, 228, 246, 0)`);
          grad.addColorStop(0.65, `rgba(216, 232, 248, ${(d.alpha * 0.32).toFixed(3)})`);
          grad.addColorStop(1, `rgba(240, 248, 255, ${(d.alpha * 0.68).toFixed(3)})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = Math.max(1.1, d.r * 0.72);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(d.x, d.y);
          ctx.stroke();

          // Leading droplet glint
          ctx.fillStyle = `rgba(236, 246, 255, ${(d.alpha * 0.72).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(d.x, d.y, Math.max(1.1, d.r * 0.52), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Rounded refracting visor droplet with dark underside rim & upper specular highlight
          const r = d.r;
          ctx.fillStyle = `rgba(204, 224, 242, ${(d.alpha * 0.16).toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(d.x, d.y, r * 0.92, r * 1.08, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(26, 40, 56, ${(d.alpha * 0.34).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.8, r * 0.22);
          ctx.beginPath();
          ctx.arc(d.x, d.y + r * 0.08, r * 0.9, Math.PI * 0.12, Math.PI * 0.88);
          ctx.stroke();

          ctx.strokeStyle = `rgba(240, 248, 255, ${(d.alpha * 0.65).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.8, r * 0.2);
          ctx.beginPath();
          ctx.arc(d.x, d.y - r * 0.05, r * 0.85, Math.PI * 1.15, Math.PI * 1.82);
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 255, 255, ${(d.alpha * 0.82).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(d.x - r * 0.28, d.y - r * 0.34, Math.max(0.7, r * 0.25), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none"
      style={{ zIndex: 0 }}
    />
  );
};
