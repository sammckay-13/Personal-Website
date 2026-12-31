"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";

const P = "vec2 p = gl_FragCoord.xy / u_res - 0.5;";
const UV = "vec2 uv = gl_FragCoord.xy / u_res;";
const main = (...lines: string[]) =>
  `void main() {\n  ${lines.join("\n  ")}\n}`;
const LESSONS = [
  {
    title: "Color",
    hint: "Make it orange. Values run from 0.0 to 1.0.",
    code: main("gl_FragColor = vec4(0.3, 0.2, 0.8, 1.0);"),
  },
  {
    title: "Coordinates",
    hint: "Swap uv.x and uv.y.",
    code: main(UV, "gl_FragColor = vec4(uv, 0.5, 1.0);"),
  },
  {
    title: "Circle",
    hint: "Widen the smoothstep numbers to make a glow.",
    code: main(
      P,
      "float c = 1.0 - smoothstep(0.25, 0.26, length(p));",
      "gl_FragColor = vec4(vec3(c), 1.0);",
    ),
  },
  {
    title: "Motion",
    hint: "Drag on the picture. Then make it pulse faster.",
    code: main(
      P,
      "float r = 0.15 + 0.05 * sin(u_time * 3.0);",
      "float d = length(p - (u_mouse - 0.5));",
      "float c = 1.0 - smoothstep(r, r + 0.01, d);",
      "gl_FragColor = vec4(c, c * 0.4, 0.6, 1.0);",
    ),
  },
  {
    title: "Tiling",
    hint: "Try 12.0 tiles.",
    code: main(
      UV,
      "vec2 cell = fract(uv * 5.0) - 0.5;",
      "float r = 0.25 + 0.15 * sin(u_time + uv.x * 6.0);",
      "float c = 1.0 - smoothstep(r, r + 0.02, length(cell));",
      "gl_FragColor = vec4(c * uv, c, 1.0);",
    ),
  },
  {
    title: "Rings",
    hint: "Change 20.0 and watch the rings.",
    code: main(
      P,
      "float d = length(p);",
      "float wave = sin(d * 20.0 - u_time * 2.0);",
      "vec3 col = 0.5 + 0.5 * cos(u_time + d * 6.0 + vec3(0.0, 2.0, 4.0));",
      "gl_FragColor = vec4(col * smoothstep(-0.2, 0.8, wave), 1.0);",
    ),
  },
];

const HEADER =
  "precision mediump float;uniform vec2 u_res,u_mouse;uniform float u_time;\n#line 1\n";
const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}";

export default function ShaderPlayground() {
  const [lesson, setLesson] = useState(0);
  const [drafts, setDrafts] = useState(() => LESSONS.map((l) => l.code));
  const [error, setError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouse = useRef<[number, number]>([0.5, 0.5]);
  const code = drafts[lesson];

  // Rebuild the shader and restart the draw loop whenever the code changes
  useEffect(() => {
    const canvas = canvasRef.current!;
    const gl = canvas.getContext("webgl");
    if (!gl) {
      setError("WebGL is not available in this browser.");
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
      const log = shaders.map((s) => gl.getShaderInfoLog(s)).join("");
      setError(log || gl.getProgramInfoLog(program) || "Shader failed");
      gl.clear(gl.COLOR_BUFFER_BIT);
    } else {
      setError("");
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW,
      );
      const a = gl.getAttribLocation(program, "a");
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

      const uRes = gl.getUniformLocation(program, "u_res");
      const uMouse = gl.getUniformLocation(program, "u_mouse");
      const uTime = gl.getUniformLocation(program, "u_time");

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

  const update = (value: string) =>
    setDrafts((d) => d.map((c, i) => (i === lesson ? value : c)));

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    mouse.current = [
      (e.clientX - r.left) / r.width,
      1 - (e.clientY - r.top) / r.height,
    ];
  };

  return (
    <div>
      <div>
        <textarea
          value={code}
          onChange={(e) => update(e.target.value)}
          spellCheck={false}
          rows={12}
          aria-label="Shader code"
          style={{
            width: "100%",
            boxSizing: "border-box",
            fontFamily: "monospace",
          }}
        />
        <button onClick={() => update(LESSONS[lesson].code)}>Reset code</button>
        <pre style={{ color: "crimson", whiteSpace: "pre-wrap" }}>{error}</pre>
      </div>
      <canvas
        ref={canvasRef}
        width={500}
        height={500}
        onPointerMove={move}
        style={{
          flex: "1 1 280px",
          maxWidth: 500,
          width: "100%",
          aspectRatio: "1",
          height: "auto",
          alignSelf: "start",
          touchAction: "none",
        }}
      />
    </div>
  );
}
