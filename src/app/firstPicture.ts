let announce: () => void;

/** Resolves once the first picture is on the screen. Whatever it does not need waits for this. */
export const firstPicture = new Promise<void>((resolve) => {
  announce = resolve;
});

export const pictureDrawn = (): void => announce();
