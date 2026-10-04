import type { FlooringConfig } from "./floorFinishTypes";
export interface FloorCell {
  readonly grain: readonly [number, number];
  readonly id: readonly [number, number];
  readonly edgeMm: number;
}
const mod = (a: number, b: number) => a - Math.floor(a / b) * b;
/** CPU reference for the shader. Coordinates and grain distances are physical mm. */
export function sampleFloorPattern(
  x: number,
  y: number,
  c: FlooringConfig,
  wood = false,
): FloorCell {
  const angle = (c.rotation * Math.PI) / 180,
    cos = Math.cos(angle),
    sin = Math.sin(angle);
  let px = cos * x + sin * y,
    py = -sin * x + cos * y;
  const w = c.widthMm,
    l = c.lengthMm;
  if (c.layout === "continuous")
    return { grain: [py, px], id: [0, 0], edgeMm: 1e8 };
  if (c.layout === "herringbone") {
    [px, py] = [(px + py) / Math.SQRT2, (-px + py) / Math.SQRT2];
    const u = Math.floor(px / w),
      v = Math.floor(py / w),
      fx = mod(px, w),
      fy = mod(py, w),
      n = Math.round(l / w),
      r = mod(u + v, 2 * n),
      a = (u + v - r) / (2 * n);
    if (r < n) {
      const along = r * w + fx;
      return {
        grain: [along, fy],
        id: [a, v - a * n],
        edgeMm: Math.min(along, l - along, fy, w - fy),
      };
    }
    const along = (r - n) * w + fy;
    return {
      grain: [along, fx],
      id: [a + 0.5, a * n + n - u],
      edgeMm: Math.min(along, l - along, fx, w - fx),
    };
  }
  if (c.layout === "chevron") {
    const a = l / Math.SQRT2,
      h = w * Math.SQRT2,
      col = Math.floor(px / a),
      xx = mod(px, a),
      sign = mod(col, 2) < 1 ? 1 : -1;
    const q = py - (sign > 0 ? xx : a - xx),
      row = Math.floor(q / h),
      across = mod(q, h) / Math.SQRT2;
    return {
      grain: [xx * Math.SQRT2 + sign * across, across],
      id: [col, row],
      edgeMm: Math.min(xx, a - xx, across, w - across),
    };
  }
  if (c.layout === "offset") {
    if (wood) py += mod(Math.floor(px / w) * 0.38196601125, 1) * l;
    else px += mod(Math.floor(py / l), 2) * w * 0.5;
  }
  const xx = mod(px, w),
    yy = mod(py, l);
  return {
    grain: [yy, xx],
    id: [Math.floor(px / w), Math.floor(py / l)],
    edgeMm: Math.min(xx, w - xx, yy, l - yy),
  };
}

/** Kept beside the CPU reference so changes to physical layout can be tested. */
export const FLOOR_PATTERN_GLSL = `
struct FloorCell { vec2 grain; vec2 id; float edge; };
FloorCell floorCellAt(vec2 p) {
 p=vec2(uFloorTurn.x*p.x+uFloorTurn.y*p.y,-uFloorTurn.y*p.x+uFloorTurn.x*p.y);
 float w=uFloorSize.x,l=uFloorSize.y;
 if(uFloorLayout==4) return FloorCell(p.yx,vec2(0.),100000.);
 if(uFloorLayout==2) {
  p=vec2(p.x+p.y,-p.x+p.y)*0.70710678118;
  vec2 cell=floor(p/w),f=mod(p,w);float n=floor(l/w+.5),r=mod(cell.x+cell.y,2.*n),a=(cell.x+cell.y-r)/(2.*n);
  if(r<n){float along=r*w+f.x;return FloorCell(vec2(along,f.y),vec2(a,cell.y-a*n),min(min(along,l-along),min(f.y,w-f.y)));}
  float along=(r-n)*w+f.y;return FloorCell(vec2(along,f.x),vec2(a+.5,a*n+n-cell.x),min(min(along,l-along),min(f.x,w-f.x)));
 }
 if(uFloorLayout==3) {
  float a=l*.70710678118,h=w*1.41421356237,col=floor(p.x/a),xx=mod(p.x,a),sgn=mod(col,2.)<1.?1.:-1.;
  float q=p.y-(sgn>0.?xx:a-xx),row=floor(q/h),across=mod(q,h)*.70710678118;
  return FloorCell(vec2(xx*1.41421356237+sgn*across,across),vec2(col,row),min(min(xx,a-xx),min(across,w-across)));
 }
 if(uFloorLayout==1){if(uFloorWood>0.5)p.y+=fract(floor(p.x/w)*.38196601125)*l;else p.x+=mod(floor(p.y/l),2.)*w*.5;}
 vec2 f=mod(p,vec2(w,l));return FloorCell(f.yx,floor(p/vec2(w,l)),min(min(f.x,w-f.x),min(f.y,l-f.y)));
}
float floorHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 floorBump(vec3 n,float height,vec3 viewPosition){
 vec3 dx=dFdx(viewPosition),dy=dFdy(viewPosition),r1=cross(dy,n),r2=cross(n,dx);
 float det=dot(dx,r1);return normalize(abs(det)*n-sign(det)*(dFdx(height)*r1+dFdy(height)*r2));
}
`;
