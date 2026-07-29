"use client";

import { useEffect, useRef, useState } from "react";
import { Circle, Layer, Line, Rect, Stage, Text } from "react-konva";

import { fontStacks, type DesignDocument } from "@/lib/domain/design/studio";

type DesignCanvasProps = { document: DesignDocument };

export default function DesignCanvas({ document }: DesignCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const resize = () => setWidth(Math.max(1, container.clientWidth));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const scale = width / document.engravingArea.widthMm;
  const height = document.engravingArea.heightMm * scale;
  const safe = document.safeRect;
  const summary = document.elements.map((element) => `${element.role}: ${element.content}`).join(". ");

  return (
    <div
      ref={containerRef}
      className="design-canvas"
      role="img"
      aria-label={`Engraving preview. ${summary}. ${document.fitsSafeArea ? "All elements fit the safe area." : "The design has safe-area warnings."}`}
    >
      <div aria-hidden="true">
        <Stage width={width} height={height}>
          <Layer>
            <Rect
              x={safe.xMm * scale}
              y={safe.yMm * scale}
              width={safe.widthMm * scale}
              height={safe.heightMm * scale}
              stroke="#bda06b"
              strokeWidth={1}
              dash={[6, 5]}
              opacity={0.7}
            />
            {document.elements.map((element) => {
              if (element.type === "icon" && element.content === "heart") {
                return <Text key={element.id} text="♥" x={element.xMm * scale} y={element.yMm * scale} width={element.widthMm * scale} height={element.heightMm * scale} fontSize={element.heightMm * scale} align="center" verticalAlign="middle" fill="#decba5" />;
              }
              if (element.type === "icon" && element.content === "compass") {
                const centerX = (element.xMm + element.widthMm / 2) * scale;
                const centerY = (element.yMm + element.heightMm / 2) * scale;
                const radius = element.widthMm * scale * 0.46;
                return [
                  <Circle key={`${element.id}-circle`} x={centerX} y={centerY} radius={radius} stroke="#decba5" strokeWidth={1.2} />,
                  <Line key={`${element.id}-vertical`} points={[centerX, centerY - radius * 0.75, centerX, centerY + radius * 0.75]} stroke="#decba5" strokeWidth={1} />,
                  <Line key={`${element.id}-horizontal`} points={[centerX - radius * 0.75, centerY, centerX + radius * 0.75, centerY]} stroke="#decba5" strokeWidth={1} />,
                ];
              }
              if (element.type === "divider") {
                return <Line key={element.id} points={[element.xMm * scale, element.yMm * scale, (element.xMm + element.widthMm) * scale, element.yMm * scale]} stroke="#decba5" strokeWidth={1} />;
              }
              return (
                <Text
                  key={element.id}
                  text={element.content}
                  x={element.xMm * scale}
                  y={element.yMm * scale}
                  width={element.widthMm * scale}
                  height={element.heightMm * scale}
                  fontSize={(element.fontSizeMm ?? 1) * scale}
                  fontFamily={fontStacks[element.fontFamily ?? "serif"]}
                  letterSpacing={(element.letterSpacingMm ?? 0) * scale}
                  align="center"
                  verticalAlign="middle"
                  fill="#decba5"
                />
              );
            })}
          </Layer>
        </Stage>
      </div>
    </div>
  );
}
