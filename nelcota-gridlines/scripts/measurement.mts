export type Measurement = {
  key: string;
  location: string;
  measuredPx: number;
  expectedPx: number;
  miss: boolean;
  point: { x: number; y: number };
  referencePoint?: { x: number; y: number };
  referenceKeys?: string[];
  physicalAxis?: "x" | "y";
  ambiguous?: true;
};
