import type { CSSProperties, ComponentType } from "react";

declare const WebThreads: ComponentType<{
  colors?: string[];
  coreColor?: string;
  backgroundColor?: string;
  threadCount?: number;
  spread?: number;
  style?: CSSProperties;
  className?: string;
  [key: string]: unknown;
}>;

export default WebThreads;
