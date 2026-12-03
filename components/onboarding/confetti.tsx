"use client"

import { useEffect, useRef } from "react"

import { cn } from "@/lib/utils"

/**
 * Confetti de partículas que salen despedidas desde la parte inferior y caen
 * con gravedad, como el confetti real.
 *
 * Se dibuja en un `<canvas>` de pantalla completa con `requestAnimationFrame`,
 * sin dependencias externas. Se monta una sola vez al llegar al paso de
 * bienvenida y se detiene solo cuando las partículas terminan su recorrido.
 * Con `prefers-reduced-motion` no se anima nada.
 */
const COLORS = [
  "#f97316",
  "#fb7185",
  "#facc15",
  "#4ade80",
  "#38bdf8",
  "#a78bfa",
  "#f472b6",
  "#22d3ee",
]

const PARTICLE_COUNT = 240
const SPAWN_WINDOW_MS = 650
const MAX_LIFETIME_MS = 10000

type Particle = {
  x: number
  y: number
  vx: number
  vy: number
  width: number
  height: number
  color: string
  rotation: number
  spin: number
  gravity: number
  sway: number
  swayPhase: number
  swaySpeed: number
  round: boolean
  bornAt: number
}

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min)
}

export function Confetti({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return
    }

    const context = canvas.getContext("2d")
    if (!context) return

    let width = window.innerWidth
    let height = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)

    function resize() {
      width = window.innerWidth
      height = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas!.width = Math.floor(width * dpr)
      canvas!.height = Math.floor(height * dpr)
      context!.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    window.addEventListener("resize", resize)

    const particles: Particle[] = []
    const start = performance.now()
    let spawned = 0
    let previous = start
    let frameId = 0

    function createParticle(now: number): Particle {
      // Tres "cañones" en la parte inferior; cada pieza sale hacia arriba con
      // un ángulo distinto y luego la gravedad la hace caer.
      const origin = Math.random()
      const originX =
        origin < 0.34
          ? randomBetween(width * 0.05, width * 0.3)
          : origin < 0.67
            ? randomBetween(width * 0.35, width * 0.65)
            : randomBetween(width * 0.7, width * 0.95)
      const angle = randomBetween(-0.55, 0.55)
      const speed = randomBetween(1120, 1680)

      return {
        x: originX,
        y: height + randomBetween(4, 40),
        vx: Math.sin(angle) * speed,
        vy: -Math.cos(angle) * speed,
        width: randomBetween(5, 11),
        height: randomBetween(8, 16),
        color: COLORS[Math.floor(Math.random() * COLORS.length)] ?? "#f97316",
        rotation: randomBetween(0, Math.PI * 2),
        spin: randomBetween(-9, 9),
        gravity: randomBetween(880, 1180),
        sway: randomBetween(20, 70),
        swayPhase: randomBetween(0, Math.PI * 2),
        swaySpeed: randomBetween(2.2, 4.6),
        round: Math.random() < 0.25,
        bornAt: now,
      }
    }

    function frame(now: number) {
      const elapsed = now - start
      const delta = Math.min((now - previous) / 1000, 0.032)
      previous = now

      const spawnTarget = Math.round(
        PARTICLE_COUNT * Math.min(elapsed / SPAWN_WINDOW_MS, 1)
      )

      while (spawned < spawnTarget) {
        particles.push(createParticle(now))
        spawned += 1
      }

      context!.clearRect(0, 0, width, height)

      for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index]
        if (!particle) continue

        const age = (now - particle.bornAt) / 1000
        const life = 1 - age / (MAX_LIFETIME_MS / 1000)

        particle.vy += particle.gravity * delta
        particle.vx *= 0.998
        particle.vy *= 0.998
        particle.x +=
          particle.vx * delta +
          Math.sin(age * particle.swaySpeed + particle.swayPhase) *
            particle.sway *
            delta
        particle.y += particle.vy * delta
        particle.rotation += particle.spin * delta

        const outOfView = particle.y > height + 60
        if (outOfView || life <= 0) {
          particles.splice(index, 1)
          continue
        }

        context!.save()
        context!.globalAlpha = Math.max(0, Math.min(1, life * 1.8))
        context!.translate(particle.x, particle.y)
        context!.rotate(particle.rotation)
        context!.fillStyle = particle.color

        if (particle.round) {
          context!.beginPath()
          context!.arc(0, 0, particle.width / 2, 0, Math.PI * 2)
          context!.fill()
        } else {
          context!.fillRect(
            -particle.width / 2,
            -particle.height / 2,
            particle.width,
            particle.height
          )
        }

        context!.restore()
      }

      if (
        elapsed < MAX_LIFETIME_MS &&
        (spawned < PARTICLE_COUNT || particles.length > 0)
      ) {
        frameId = requestAnimationFrame(frame)
      } else {
        context!.clearRect(0, 0, width, height)
      }
    }

    frameId = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(frameId)
      window.removeEventListener("resize", resize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 z-50 size-full",
        className
      )}
    />
  )
}
