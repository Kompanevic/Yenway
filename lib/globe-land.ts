// Точки суши для глобуса на главной. Маска посчитана заранее по карте Natural
// Earth 1:110m (public domain): один бит на точку сетки с шагом STEP градусов.
const STEP = 2.4;
const MASK =
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAcAAAAAAAAAAAAAAHAAAAAAAAAAAAQAAADAAAAAAAAAAABAAAAAABwAAAAAAAAAgIAAAAAAcAAAAAAAAAAAABAAAAAAfgAAAAAAAAAADwAAAAAAeAEAAAQAAAAY+AAAAAAAAH8AAIAHAAAAPH8AAAAAAAD/AAAAHwAAAPj/AQAAAAAA+AcAAPgBAACA/z8AAAAAAAD+AwAA/hAAAMD/HwAAAAAAAPwfAAD4xwAAAP5/AAAAAAAAwP8BAMB/DAAAAP8HAAAAAAAA+H8AAPA/BwAAAP8BIAAAAAAA/n8AAPB/BAAAAD4DAAAAAAAA/v8BAMD/EQAAAOAEAAAAAAAA+P8fAAD+DwAAAAAAAAAAAAAAgP//AwDg/wAAAMAAFgAAAAAAAPj/PwAA/B8AAAABwA8AAAAAAAD+/wMAgP8HAABgNj0AAAAAAACA/x8AAPD/AwAAzI0AAAAAAAAAwP8DAAD8/wEAAPMAAAAAAAAAAPB/AAAA//8AAOAwAAAAAAAAAAD8AwDg//8/AAgIJAAAAAAAAADwPwAA/v//B8CAAAAAAAAAAACAMAAA8P//TwAGNAAAAAAAAAAABwAAwP///wAY8EEAAAAAAABAAwAAgP//nwM46CEAAAAAAABwgwUAwP//5wc+vAAAAAAAAADPCAAA+P///sDnFwAAAAAAAHQAAADA///7h///AQAAAAAA8AEAAID///v4//8DAAAAAAB8EAAAwP//7///fwAAAAAA6P8AAAD8//////8AAAAAAPj/AQAA/gH+//9/BAAAAAD/fwAAgB/y////0wEAAAD+/wEAgEP68///EQEAAID/fwAAcGB////fAAAAAPz/AwDgyWH///8IAAAA//8DAPDe8///XwAAAP7/IgDwf////w8AAID/PwGA/////38AAMD//wBw/////0cAAP/vA8D0////QQDB/zgAyP7//w8Dxv8YAOD+//9X4P+PMID9////4P9rRrD////f/28OcN////yTeODA/z/AzAfA/wOQ8ADwAID4gJgA/AEAAA8AAA==";

const RAD = Math.PI / 180;

export type Vec3 = [number, number, number];

export function toVec(lon: number, lat: number): Vec3 {
  const c = Math.cos(lat * RAD);
  return [c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD)];
}

export function landPoints(): Vec3[] {
  const bytes = atob(MASK);
  const out: Vec3[] = [];
  let k = 0;
  for (let lat = -56; lat <= 82; lat += STEP) {
    const n = Math.round((360 / STEP) * Math.cos(lat * RAD));
    for (let i = 0; i < n; i++, k++) {
      if (bytes.charCodeAt(k >> 3) & (1 << (k & 7))) out.push(toVec(-180 + (360 * i) / n, lat));
    }
  }
  return out;
}
