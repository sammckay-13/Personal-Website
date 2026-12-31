"use client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ShadColorPicker } from "@/components/ui/color-picker";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
  const [userCode, setUserCode] = useState(LESSONS[0].code);
  const [code, setCode] = useState(LESSONS[0].code);
  const [error, setError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouse = useRef<[number, number]>([0.5, 0.5]);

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

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    mouse.current = [
      (e.clientX - r.left) / r.width,
      1 - (e.clientY - r.top) / r.height,
    ];
  };

  return (
    <Tooltip>
      <div className="flex flex-col gap-7 md:flex-row md:ml-15">
        <div className="flex flex-col ml-15 md:w-[50%] w-[75%] p-1 h-full rounded">
          <Textarea
            className="w-full min-h-130 mt-14 bg-white"
            placeholder="Paste SVG Data Here"
            value={userCode}
            onChange={(e) => setUserCode(e.target.value)}
          />
          <div className="flex flex-row justify-between w-full">
            <Button
              className="flex items-center w-full justify-center mt-2 text-white rounded hover:bg-[#c74119] bg-[#e64d1f] p-1 font-semibold"
              onClick={() => setUserCode("")}
            >
              Clear
            </Button>
          </div>
          <TooltipTrigger></TooltipTrigger>
          <Button
            className="flex-1 text-white bg-[#a02020] hover:bg-[#c74119] font-semibold"
            onClick={() => setCode(userCode)}
          >
            Render
          </Button>
        </div>
        <TooltipContent className="bg-green text-[#fffbee] text-md border">
          Clear Shader Data
        </TooltipContent>
        <div className="flex flex-row gap-2 mt-2"></div>
        <div></div>

        <canvas
          ref={canvasRef}
          width={500}
          height={500}
          onPointerMove={move}
          className="mt-20 rounded-lg border border-[#fffbee]"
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
    </Tooltip>
  );
}
