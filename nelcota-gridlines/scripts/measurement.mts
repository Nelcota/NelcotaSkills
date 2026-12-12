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

  category?:
    | "alignment"
    | "spacing"
    | "padding"
    | "component"
    | "overlap"
    | "overflow"
    | "clipping"
    | "optical";
  confidence?: "high" | "medium" | "low";
  basis?: "rule" | "peers" | "css" | "symmetry" | "geometry" | "ink";
  support?: { matching: number; total: number };

  token?: string;
  hints?: string[];
  cause?: string;
};
