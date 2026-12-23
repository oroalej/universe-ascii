import type { IauRotation } from '@/core/bodies/types.ts';
import { DAYS_PER_JULIAN_CENTURY, DEG } from '@/core/constants.ts';
import type { Mat3 } from '@/core/math/mat3.ts';

export interface PoleAndMeridian {
  /** North pole in ICRF, degrees. */
  ra: number;
  dec: number;
  /** Prime meridian angle W, degrees, not reduced. */
  w: number;
}

/** Evaluates a WGCCRE rotation model at `tdb`. */
export function poleAndMeridian(model: IauRotation, tdb: number): PoleAndMeridian {
  const t = tdb / DAYS_PER_JULIAN_CENTURY;
  let ra = model.poleRa[0] + model.poleRa[1] * t;
  let dec = model.poleDec[0] + model.poleDec[1] * t;
  const turns = model.later && tdb >= model.later.from ? model.later.w : model.w;
  let w = turns[0] + (turns[1] + turns[2] * tdb) * tdb;
  if (model.periodic) {
    for (const term of model.periodic) {
      const argument = (term.phase + (term.rate + (term.acceleration ?? 0) * t) * t) * DEG;
      const sin = Math.sin(argument);
      ra += (term.ra ?? 0) * sin;
      dec += (term.dec ?? 0) * Math.cos(argument);
      w += (term.w ?? 0) * sin;
    }
  }
  return { ra, dec, w };
}

/** Body-fixed to ICRF: Rz(90 + ra) Rx(90 - dec) Rz(W), written out to avoid temporaries. */
export function iauBodyToIcrf(model: IauRotation, tdb: number, out: Mat3): Mat3 {
  const { ra, dec, w } = poleAndMeridian(model, tdb);
  const sa = Math.sin(ra * DEG);
  const ca = Math.cos(ra * DEG);
  const sd = Math.sin(dec * DEG);
  const cd = Math.cos(dec * DEG);
  const wRad = (w % 360) * DEG;
  const sw = Math.sin(wRad);
  const cw = Math.cos(wRad);
  // Columns are the body axes in ICRF. The prime meridian is measured by W from
  // the node (-sa, ca, 0), where the body equator crosses the ICRF equator.
  out[0] = -sa * cw - ca * sd * sw;
  out[1] = sa * sw - ca * sd * cw;
  out[2] = ca * cd;
  out[3] = ca * cw - sa * sd * sw;
  out[4] = -ca * sw - sa * sd * cw;
  out[5] = sa * cd;
  out[6] = cd * sw;
  out[7] = cd * cw;
  out[8] = sd;
  return out;
}
