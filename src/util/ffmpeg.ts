import { execFile } from 'node:child_process';
import path from 'node:path';

function run(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

export async function hasFfmpeg(): Promise<boolean> {
  try {
    await run('ffmpeg', ['-version']);
    return true;
  } catch {
    return false;
  }
}

export async function transcodeToMp4(input: string, outputDir: string): Promise<string> {
  const output = path.join(outputDir, `${path.parse(input).name}.transcoded.mp4`);
  await run('ffmpeg', [
    '-i',
    input,
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-c:a',
    'aac',
    '-movflags',
    '+faststart',
    '-y',
    output
  ]);
  return output;
}
