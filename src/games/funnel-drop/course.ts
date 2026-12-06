export const FIELD_H = 1.7;
export interface CourseSlice {
  center: number;
  halfWidth: number;
}

// Control points stay inside the board and narrow toward a ball-sized exit.
// Interpolating both walls with the same weights preserves those bounds.
export function generateCourse(rand: () => number): CourseSlice[] {
  const controls: CourseSlice[] = [{ center: 0.5, halfWidth: 0.46 }];
  for (const [minWidth, maxWidth] of [
    [0.35, 0.45],
    [0.23, 0.34],
    [0.14, 0.22],
    [0.055, 0.065],
  ]) {
    const halfWidth = minWidth + rand() * (maxWidth - minWidth);
    const bend = Math.min(0.24, 0.47 - halfWidth);
    controls.push({ center: 0.5 + (2 * rand() - 1) * bend, halfWidth });
  }

  return Array.from({ length: 61 }, (_, i) => {
    const section = Math.min(Math.floor(i / 15), controls.length - 2);
    const t = i / 15 - section;
    const blend = t * t * (3 - 2 * t);
    const from = controls[section];
    const to = controls[section + 1];
    return {
      center: from.center + blend * (to.center - from.center),
      halfWidth: from.halfWidth + blend * (to.halfWidth - from.halfWidth),
    };
  });
}

// Use the exact line segments drawn by the SVG for collision checks.
export function courseAt(course: CourseSlice[], y: number): CourseSlice {
  const offset = Math.min(1, Math.max(0, y / FIELD_H)) * (course.length - 1);
  const i = Math.min(Math.floor(offset), course.length - 2);
  const t = offset - i;
  const a = course[i];
  const b = course[i + 1];
  return {
    center: a.center + t * (b.center - a.center),
    halfWidth: a.halfWidth + t * (b.halfWidth - a.halfWidth),
  };
}
