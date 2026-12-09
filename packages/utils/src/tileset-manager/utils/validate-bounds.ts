import { TileBounds } from '../types';

/**
 * 校验 extent 合法性，非法时回退为全球范围
 * bounds 顺序为 [west, south, east, north]
 */
export function validateBounds(
  bounds: [number, number, number, number],
): TileBounds {
  // make sure the bounds property contains valid longitude and latitudes
  // bounds 顺序为 [west, south, east, north]
  if (!Array.isArray(bounds) || bounds.length !== 4) {
    return [-180, -90, 180, 90];
  }
  const west = bounds[0];
  const south = bounds[1];
  const east = bounds[2];
  const north = bounds[3];

  // 非法 bounds：左>右、上<下
  if (west > east || north < south) return [-180, -90, 180, 90];

  // 非法 bounds：宽/高过小（< 0.00005）
  if (
    Math.abs(east - west) < 0.00005 ||
    Math.abs(north - south) < 0.00005
  ) {
    return [-180, -90, 180, 90];
  }

  // 非法 bounds：四角都接近 0（|值| < 0.5）
  if (
    Math.abs(west) < 0.5 &&
    Math.abs(east) < 0.5 &&
    Math.abs(south) < 0.5 &&
    Math.abs(north) < 0.5
  ) {
    return [-180, -90, 180, 90];
  }

  // 仅 x 方向超出全球范围（左 < -180 或右 > 180），只修正 x 方向，y 方向保持原样
  if (west < -180 || east > 180) {
    return [-180, south, 180, north];
  }
  return [
    Math.max(-180, west),
    Math.max(-90, south),
    Math.min(180, east),
    Math.min(90, north),
  ];
}
