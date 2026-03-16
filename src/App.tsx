import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Timer, Trophy, RefreshCw, Move, ArrowRight, LogOut } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// --- Constants ---
const TILE_SIZE = 64;
const FOV = Math.PI / 3; // 60 degrees
const RESOLUTION = 2; // Render every N pixels for performance
const ROTATION_SPEED = 0.05;
const MOVE_SPEED = 3.5;
const WALL_COLOR = '#3b82f6'; // Blue-500
const EXIT_COLOR = '#10b981'; // Emerald-500
const CEILING_COLOR = '#1e293b'; // Slate-800
const FLOOR_COLOR = '#0f172a'; // Slate-900

// --- Types ---
type Point = { x: number; y: number };
type GameState = 'START' | 'PLAYING' | 'WON';

// --- Maze Generation (Recursive Backtracker) ---
const generateMaze = (width: number, height: number) => {
  const maze = Array(height).fill(null).map(() => Array(width).fill(1));
  const stack: [number, number][] = [];
  
  const startX = 1;
  const startY = 1;
  maze[startY][startX] = 0;
  stack.push([startX, startY]);

  const directions = [[0, 2], [0, -2], [2, 0], [-2, 0]];

  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const neighbors = directions
      .map(([dx, dy]) => [cx + dx, cy + dy])
      .filter(([nx, ny]) => 
        nx > 0 && nx < width - 1 && ny > 0 && ny < height - 1 && maze[ny][nx] === 1
      );

    if (neighbors.length > 0) {
      const [nx, ny] = neighbors[Math.floor(Math.random() * neighbors.length)];
      maze[ny][nx] = 0;
      maze[cy + (ny - cy) / 2][cx + (nx - cx) / 2] = 0;
      stack.push([nx, ny]);
    } else {
      stack.pop();
    }
  }

  // Set Exit
  let exitX = width - 2;
  let exitY = height - 2;
  // Ensure exit is on a path
  if (maze[exitY][exitX] === 1) {
    if (maze[exitY - 1][exitX] === 0) exitY--;
    else if (maze[exitY][exitX - 1] === 0) exitX--;
  }
  maze[exitY][exitX] = 2; // 2 is the exit

  return { maze, startX, startY, exitX, exitY };
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<GameState>('START');
  const [mazeData, setMazeData] = useState(generateMaze(15, 15));
  const [player, setPlayer] = useState({ x: 0, y: 0, dir: 0 });
  const [time, setTime] = useState(0);
  const [score, setScore] = useState(0);
  const requestRef = useRef<number>(0);
  const keys = useRef<{ [key: string]: boolean }>({});

  // Initialize game
  const initGame = useCallback(() => {
    const newMaze = generateMaze(15, 15);
    setMazeData(newMaze);
    setPlayer({
      x: newMaze.startX * TILE_SIZE + TILE_SIZE / 2,
      y: newMaze.startY * TILE_SIZE + TILE_SIZE / 2,
      dir: 0
    });
    setTime(0);
    setGameState('PLAYING');
  }, []);

  // Handle Input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = true; };
    const handleKeyUp = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = false; };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Game Loop
  const update = useCallback(() => {
    if (gameState !== 'PLAYING') return;

    setPlayer(prev => {
      let { x, y, dir } = prev;
      const { maze } = mazeData;

      // Rotation
      if (keys.current['arrowleft'] || keys.current['q']) dir -= ROTATION_SPEED;
      if (keys.current['arrowright'] || keys.current['e']) dir += ROTATION_SPEED;

      // Movement
      let dx = 0;
      let dy = 0;
      if (keys.current['w']) {
        dx += Math.cos(dir) * MOVE_SPEED;
        dy += Math.sin(dir) * MOVE_SPEED;
      }
      if (keys.current['s']) {
        dx -= Math.cos(dir) * MOVE_SPEED;
        dy -= Math.sin(dir) * MOVE_SPEED;
      }
      if (keys.current['a']) {
        dx += Math.cos(dir - Math.PI / 2) * MOVE_SPEED;
        dy += Math.sin(dir - Math.PI / 2) * MOVE_SPEED;
      }
      if (keys.current['d']) {
        dx += Math.cos(dir + Math.PI / 2) * MOVE_SPEED;
        dy += Math.sin(dir + Math.PI / 2) * MOVE_SPEED;
      }

      // Simple Collision Detection
      const nextX = x + dx;
      const nextY = y + dy;
      const padding = 15;

      const checkWall = (px: number, py: number) => {
        const mx = Math.floor(px / TILE_SIZE);
        const my = Math.floor(py / TILE_SIZE);
        if (my < 0 || my >= maze.length || mx < 0 || mx >= maze[0].length) return true;
        return maze[my][mx] === 1;
      };

      const checkExit = (px: number, py: number) => {
        const mx = Math.floor(px / TILE_SIZE);
        const my = Math.floor(py / TILE_SIZE);
        return maze[my]?.[mx] === 2;
      };

      if (!checkWall(nextX + (dx > 0 ? padding : -padding), y)) x = nextX;
      if (!checkWall(x, nextY + (dy > 0 ? padding : -padding))) y = nextY;

      if (checkExit(x, y)) {
        setGameState('WON');
        setScore(Math.max(1000 - time, 100));
      }

      return { x, y, dir };
    });

    setTime(prev => prev + 1/60);
    draw();
    requestRef.current = requestAnimationFrame(update);
  }, [gameState, mazeData, time]);

  useEffect(() => {
    if (gameState === 'PLAYING') {
      requestRef.current = requestAnimationFrame(update);
    }
    return () => cancelAnimationFrame(requestRef.current);
  }, [update, gameState]);

  // Rendering Engine (Raycasting)
  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const { maze } = mazeData;

    // Clear background
    ctx.fillStyle = CEILING_COLOR;
    ctx.fillRect(0, 0, width, height / 2);
    ctx.fillStyle = FLOOR_COLOR;
    ctx.fillRect(0, height / 2, width, height / 2);

    // Cast Rays
    for (let i = 0; i < width; i += RESOLUTION) {
      const rayAngle = (player.dir - FOV / 2) + (i / width) * FOV;
      
      let distance = 0;
      let hitWall = false;
      let hitType = 0;

      const stepX = Math.cos(rayAngle);
      const stepY = Math.sin(rayAngle);

      let rayX = player.x;
      let rayY = player.y;

      while (!hitWall && distance < 800) {
        distance += 2;
        rayX = player.x + stepX * distance;
        rayY = player.y + stepY * distance;

        const mx = Math.floor(rayX / TILE_SIZE);
        const my = Math.floor(rayY / TILE_SIZE);

        if (my < 0 || my >= maze.length || mx < 0 || mx >= maze[0].length) {
          hitWall = true;
          distance = 800;
        } else if (maze[my][mx] > 0) {
          hitWall = true;
          hitType = maze[my][mx];
        }
      }

      // Fix fisheye effect
      const correctedDistance = distance * Math.cos(rayAngle - player.dir);
      const wallHeight = (TILE_SIZE * height) / correctedDistance;

      // Shading based on distance
      const brightness = Math.max(0, 1 - correctedDistance / 600);
      
      if (hitType === 1) {
        ctx.fillStyle = `rgba(59, 130, 246, ${brightness})`; // Blue
      } else if (hitType === 2) {
        ctx.fillStyle = `rgba(16, 185, 129, ${brightness})`; // Emerald
      }

      ctx.fillRect(i, (height - wallHeight) / 2, RESOLUTION, wallHeight);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 font-sans">
      {/* Game Header */}
      <div className="w-full max-w-4xl flex justify-between items-center mb-4 px-2">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-slate-900/50 px-4 py-2 rounded-xl border border-white/5">
            <Timer className="w-4 h-4 text-blue-400" />
            <span className="font-mono text-xl">{time.toFixed(1)}s</span>
          </div>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white hidden sm:block">3D MAZE ESCAPE</h1>
        <div className="flex items-center gap-2 bg-slate-900/50 px-4 py-2 rounded-xl border border-white/5">
          <Trophy className="w-4 h-4 text-emerald-400" />
          <span className="font-mono text-xl">{Math.floor(score)}</span>
        </div>
      </div>

      {/* Game Viewport */}
      <div className="relative w-full max-w-4xl aspect-video rounded-2xl overflow-hidden shadow-2xl border-4 border-slate-800 bg-black">
        <canvas
          ref={canvasRef}
          width={800}
          height={450}
          className="w-full h-full object-cover"
        />

        {/* Overlays */}
        <AnimatePresence>
          {gameState === 'START' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-8 text-center"
            >
              <motion.div
                initial={{ y: 20 }}
                animate={{ y: 0 }}
                className="max-w-md"
              >
                <div className="w-20 h-20 bg-blue-500/20 rounded-3xl flex items-center justify-center mx-auto mb-6 border border-blue-500/30">
                  <Move className="w-10 h-10 text-blue-400" />
                </div>
                <h2 className="text-4xl font-black mb-4 tracking-tighter">FIND THE EXIT</h2>
                <p className="text-slate-400 mb-8 leading-relaxed">
                  Navigate through the randomly generated maze. Find the <span className="text-emerald-400 font-bold">green exit door</span> to escape.
                </p>
                <div className="grid grid-cols-2 gap-4 mb-8 text-sm">
                  <div className="bg-slate-900 p-3 rounded-xl border border-white/5">
                    <p className="text-slate-500 uppercase text-[10px] font-bold tracking-widest mb-1">Move</p>
                    <p className="font-mono">W A S D</p>
                  </div>
                  <div className="bg-slate-900 p-3 rounded-xl border border-white/5">
                    <p className="text-slate-500 uppercase text-[10px] font-bold tracking-widest mb-1">Look</p>
                    <p className="font-mono">ARROWS / Q E</p>
                  </div>
                </div>
                <button
                  onClick={initGame}
                  className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 rounded-xl transition-all flex items-center justify-center gap-2 group"
                >
                  START MISSION
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </button>
              </motion.div>
            </motion.div>
          )}

          {gameState === 'WON' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-emerald-950/90 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center"
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="max-w-md"
              >
                <div className="w-24 h-24 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-[0_0_50px_rgba(16,185,129,0.4)]">
                  <LogOut className="w-12 h-12 text-white" />
                </div>
                <h2 className="text-5xl font-black mb-2 tracking-tighter text-white">YOU ESCAPED!</h2>
                <p className="text-emerald-200/70 mb-8">Mission accomplished in {time.toFixed(1)} seconds.</p>
                
                <div className="bg-emerald-900/50 p-6 rounded-2xl border border-emerald-400/20 mb-8">
                  <p className="text-emerald-400 uppercase text-xs font-bold tracking-widest mb-1">Final Score</p>
                  <p className="text-5xl font-mono font-black text-white">{Math.floor(score)}</p>
                </div>

                <button
                  onClick={initGame}
                  className="w-full bg-white text-emerald-950 font-bold py-4 rounded-xl hover:bg-emerald-50 transition-all flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-5 h-5" />
                  PLAY AGAIN
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mini-map */}
        {gameState === 'PLAYING' && (
          <div className="absolute bottom-4 left-4 w-32 h-32 bg-slate-950/80 rounded-xl border border-white/10 p-1 backdrop-blur-sm hidden sm:block">
            <div className="relative w-full h-full grid grid-cols-15 grid-rows-15 gap-px">
              {mazeData.maze.map((row, y) => 
                row.map((cell, x) => (
                  <div 
                    key={`${x}-${y}`} 
                    className={`w-full h-full rounded-[1px] ${
                      cell === 1 ? 'bg-slate-700' : 
                      cell === 2 ? 'bg-emerald-500' : 
                      'bg-transparent'
                    }`}
                  />
                ))
              )}
              {/* Player dot */}
              <div 
                className="absolute w-1.5 h-1.5 bg-red-500 rounded-full shadow-[0_0_5px_rgba(239,68,68,0.8)]"
                style={{
                  left: `${(player.x / (mazeData.maze[0].length * TILE_SIZE)) * 100}%`,
                  top: `${(player.y / (mazeData.maze.length * TILE_SIZE)) * 100}%`,
                  transform: 'translate(-50%, -50%)'
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Footer Instructions */}
      <div className="mt-8 text-slate-500 text-sm flex gap-8">
        <div className="flex items-center gap-2">
          <kbd className="bg-slate-900 px-2 py-1 rounded border border-white/5 text-slate-300">WASD</kbd>
          <span>Move</span>
        </div>
        <div className="flex items-center gap-2">
          <kbd className="bg-slate-900 px-2 py-1 rounded border border-white/5 text-slate-300">Arrows</kbd>
          <span>Look</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-emerald-500 rounded-full" />
          <span>Exit</span>
        </div>
      </div>
    </div>
  );
}
