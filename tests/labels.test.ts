import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { FIELD_OF_VIEW } from '@/app/CameraRig.ts';
import { LabelBoard } from '@/scene/labels/LabelBoard.ts';

const SIZE = { width: 1000, height: 600 };

function createBoard(...names: string[]) {
  const labels = new Map(
    names.map((name) => [name, { hidden: true, textContent: name, style: { transform: '' } }]),
  );
  const board = new LabelBoard(labels as unknown as ReadonlyMap<string, HTMLElement>);
  const camera = new PerspectiveCamera(FIELD_OF_VIEW);
  camera.updateMatrixWorld();
  const frame = (place: () => void) => {
    board.begin(camera, SIZE, 1);
    place();
    board.finish();
  };
  const shown = () => names.filter((name) => !labels.get(name)!.hidden);
  return { board, labels, frame, shown };
}

describe('board of names', () => {
  it('gives the room to whoever comes first', () => {
    const { board, frame, shown } = createBoard('earth', 'moon', 'mars');
    frame(() => {
      expect(board.place('earth', 100, 100)).toBe(true);
      expect(board.place('moon', 110, 104)).toBe(false);
      expect(board.place('mars', 100, 300)).toBe(true);
    });
    expect(shown()).toEqual(['earth', 'mars']);
  });

  it('always shows the required ones', () => {
    const { board, frame, shown } = createBoard('earth', 'moon');
    frame(() => {
      board.place('earth', 100, 100);
      expect(board.place('moon', 100, 100, true)).toBe(true);
    });
    expect(shown()).toEqual(['earth', 'moon']);
  });

  it('hides a name as soon as nobody places it', () => {
    const { board, frame, shown } = createBoard('earth', 'moon');
    frame(() => {
      board.place('earth', 100, 100);
      board.place('moon', 100, 300);
    });
    frame(() => board.place('moon', 100, 300));
    expect(shown()).toEqual(['moon']);
    frame(() => {});
    expect(shown()).toEqual([]);
  });

  it('finds places on the screen, and none behind the camera', () => {
    const { board, frame } = createBoard();
    frame(() => {
      expect(board.project(0, 0, -5)).toEqual({ x: 500, y: 300 });
      expect(board.project(0, 0, 5)).toBeNull();
      expect(board.project(100, 0, -5)).toBeNull();
    });
    // The top edge of the picture is half the field of view away from its middle.
    const top = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
    expect(board.project(0, top, -1)!.y).toBeCloseTo(0, 6);
  });
});
