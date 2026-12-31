"use client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from 'react';

const P = 'vec2 p = gl_FragCoord.xy / u_res - 0.5;';
const UV = 'vec2 uv = gl_FragCoord.xy / u_res;';
const main = (...lines: string[]) => `void main() {\n  ${lines.join('\n  ')}\n}`;

const LESSONS = [
  { title: 'Color', hint: 'Make it orange. Values run from 0.0 to 1.0.',
    code: main('gl_FragColor = vec4(0.3, 0.2, 0.8, 1.0);') },
  { title: 'Coordinates', hint: 'Swap uv.x and uv.y.',
    code: main(UV, 'gl_FragColor = vec4(uv, 0.5, 1.0);') },
  { title: 'Circle', hint: 'Widen the smoothstep numbers to make a glow.',
    code: main(P, 'float c = 1.0 - smoothstep(0.25, 0.26, length(p));',
      'gl_FragColor = vec4(vec3(c), 1.0);') },
  { title: 'Motion', hint: 'Drag on the picture. Then make it pulse faster.',
    code: main(P, 'float r = 0.15 + 0.05 * sin(u_time * 3.0);',
      'float d = length(p - (u_mouse - 0.5));',
      'float c = 1.0 - smoothstep(r, r + 0.01, d);',
      'gl_FragColor = vec4(c, c * 0.4, 0.6, 1.0);') },
  { title: 'Tiling', hint: 'Try 12.0 tiles.',
    code: main(UV, 'vec2 cell = fract(uv * 5.0) - 0.5;',
      'float r = 0.25 + 0.15 * sin(u_time + uv.x * 6.0);',
      'float c = 1.0 - smoothstep(r, r + 0.02, length(cell));',
      'gl_FragColor = vec4(c * uv, c, 1.0);') },
  { title: 'Rings', hint: 'Change 20.0 and watch the rings.',
    code: main(P, 'float d = length(p);',
      'float wave = sin(d * 20.0 - u_time * 2.0);',
      'vec3 col = 0.5 + 0.5 * cos(u_time + d * 6.0 + vec3(0.0, 2.0, 4.0));',
      'gl_FragColor = vec4(col * smoothstep(-0.2, 0.8, wave), 1.0);') },
];

const WAVE_DOTS = `float random(vec2 id) {
  return fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.y;
  vec2 q = uv * 24.0 - vec2(u_time * 2.0, 0.0);
  q.y += 0.6 * sin(q.x * 0.4 + u_time * 2.0);

  vec2 cell = fract(q) - 0.5;
  float dotShape = 1.0 - smoothstep(0.18, 0.25, length(cell));
  float wave = 0.5 + 0.5 * sin(uv.x * 8.0 + uv.y * 4.0 - u_time * 2.5);
  float level = mix(0.4, 1.0, random(mod(floor(q), 64.0))) * wave;

  vec3 col = mix(vec3(0.07, 0.20, 0.55), vec3(0.45, 0.75, 1.0),
                 smoothstep(0.0, 0.5, level));
  col = mix(col, vec3(1.0), smoothstep(0.5, 0.9, level));
  gl_FragColor = vec4(mix(vec3(0.02, 0.04, 0.12), col, dotShape), 1.0);
}`;

const SPIRAL = `void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;
  float d = length(p);
  float wave = sin(d * 25.0 - u_time * 4.0 + atan(p.y, p.x) * 5.0);
  vec3 col = 0.5 + 0.5 * cos(u_time + d * 5.0 + vec3(0.0, 2.0, 4.0));
  gl_FragColor = vec4(col * smoothstep(-0.3, 0.6, wave), 1.0);
}`;

const PRESETS = [
  { title: "Wave dots", code: WAVE_DOTS },
  { title: "Spiral", code: SPIRAL },
  ...LESSONS,
];

const HEADER =
  'precision mediump float;uniform vec2 u_res,u_mouse;uniform float u_time;\n#line 1\n';
const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}';

export default function ShaderPlayground() {
  const [preset, setPreset] = useState(PRESETS[0].title);
  const [userCode, setUserCode] = useState(PRESETS[0].code);
  const [code, setCode] = useState(PRESETS[0].code);
  const [error, setError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouse = useRef<[number, number]>([0.5, 0.5]);

  // Rebuild the shader and restart the draw loop whenever the code changes
  useEffect(() => {
    const canvas = canvasRef.current!;
    const gl = canvas.getContext('webgl');
    if (!gl) {
      setError('WebGL is not available in this browser.');
      return;
    }
    const program = gl.createProgram()!;
    const shaders: WebGLShader[] = [];
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, HEADER + code],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      shaders.push(shader);
    }
    gl.linkProgram(program);

    const buffer = gl.createBuffer();
    let frame = 0;

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = shaders.map((s) => gl.getShaderInfoLog(s)).join('');
      setError(log || gl.getProgramInfoLog(program) || 'Shader failed');
      gl.clear(gl.COLOR_BUFFER_BIT);
    } else {
      setError('');
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(program, 'a');
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

      const uRes = gl.getUniformLocation(program, 'u_res');
      const uMouse = gl.getUniformLocation(program, 'u_mouse');
      const uTime = gl.getUniformLocation(program, 'u_time');

      const draw = (ms: number) => {
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform2f(uMouse, ...mouse.current);
        gl.uniform1f(uTime, ms / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    }

    return () => {
      cancelAnimationFrame(frame);
      shaders.forEach((s) => gl.deleteShader(s));
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
    };
  }, [code]);

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    mouse.current = [
      (e.clientX - r.left) / r.width,
      1 - (e.clientY - r.top) / r.height,
    ];
  };

  const loadPreset = (next: (typeof PRESETS)[number]) => {
    setPreset(next.title);
    setUserCode(next.code);
    setCode(next.code);
  };

  return (
    <div className="flex flex-col gap-10 p-6 ml-26 mt-5 md:flex-row md:items-start">
      <div className="flex w-full flex-col gap-2 md:w-1/2">
        <DropdownMenu>
          <DropdownMenuTrigger>
            <Button variant="outline" className="self-start">
              Preset: {preset}
              <ChevronDown/>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="bg-[#6f5345]">
            {PRESETS.map((p) => (
              <DropdownMenuItem key={p.title} onClick={() => loadPreset(p)}>
                {p.title}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Textarea
          className="min-h-130 w-full bg-white font-mono dark:text-white text-[#6f5345]"
          placeholder="Write your shader here"
          aria-label="Shader code"
          spellCheck={false}
          value={userCode}
          onChange={(e) => setUserCode(e.target.value)}
        />

        <div className="flex gap-2">
          <Button
            className="flex-1 bg-[#06825c] font-semibold text-white hover:bg-[#036e4e] w-50"
            onClick={() => setCode(userCode)}
          >
            Render
          </Button>
          <Tooltip>
            <TooltipTrigger>
              <Button
                className="bg-[#e64d1f] font-semibold text-white hover:bg-[#c74119] w-50"
                onClick={() => setUserCode("")}
              >
                Clear
              </Button>
            </TooltipTrigger>
            <TooltipContent className="bg-[#6f5345] text-[#fffbee]">
              Clear shader code
            </TooltipContent>
          </Tooltip>
        </div>
        <pre className="whitespace-pre-wrap text-sm text-red-600">{error}</pre>
      </div>

      <canvas
        ref={canvasRef}
        width={500}
        height={500}
        onPointerMove={move}
        className="aspect-square w-full max-w-125 mt-13 touch-none rounded-lg border border-[#6f5345] dark:border-[#fffbee]"
      />
    </div>
  );
}