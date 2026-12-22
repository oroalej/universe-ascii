import { soundOf } from '@/core/gravity/firstWave.ts';

/** Small speakers cannot play the real notes, so they come a second time, this many hertz higher. */
export const RAISED_BY = 400;
const PAUSE_SECONDS = 0.5;
const VOLUME = 0.6;

let audio: AudioContext | null = null;
let playing: AudioBufferSourceNode[] = [];

/** Plays the wave twice, first as it was and then higher. A second call starts it again. */
export async function playWave(): Promise<void> {
  audio ??= new AudioContext();
  await audio.resume();
  for (const source of playing) source.stop();
  let start = audio.currentTime + 0.05;
  playing = [0, RAISED_BY].map((raisedBy) => {
    const samples = soundOf(audio!.sampleRate, raisedBy);
    const buffer = audio!.createBuffer(1, samples.length, audio!.sampleRate);
    buffer.getChannelData(0).set(samples);
    const source = new AudioBufferSourceNode(audio!, { buffer });
    source.connect(new GainNode(audio!, { gain: VOLUME })).connect(audio!.destination);
    source.start(start);
    start += buffer.duration + PAUSE_SECONDS;
    return source;
  });
}
