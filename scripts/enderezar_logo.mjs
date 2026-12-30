import ZAI from 'z-ai-web-dev-sdk';
import fs from 'fs';

const SRC = '/home/z/my-project/download/logo-opciones/diseno-2-kawaii.png';
const OUT = '/home/z/my-project/download/logo-opciones/logo-final-endorazado.png';

async function main() {
  const zai = await ZAI.create();
  const b64 = fs.readFileSync(SRC).toString('base64');
  const dataUrl = `data:image/png;base64,${b64}`;

  const prompt = [
    'Straighten the cute guinea pig mascot pose: make it perfectly upright,',
    'vertically symmetric and horizontally centered, sitting straight facing forward,',
    'with both front paws hugging the golden coin held at chest level in the middle.',
    'Keep the exact same flat vector kawaii style, same ginger orange fur with white',
    'belly and white blaze on face, same big dark brown eyes, same golden coin with',
    'dollar sign, no outline, no border, no shadow, plain white background.'
  ].join(' ');

  const response = await zai.images.generations.edit({
    prompt,
    images: [{ url: dataUrl }],
    size: '1024x1024',
  });

  const out = response.data[0].base64;
  if (!out) throw new Error('No image returned');
  fs.writeFileSync(OUT, Buffer.from(out, 'base64'));
  console.log('OK saved', OUT, fs.statSync(OUT).size, 'bytes');
}

main().catch((e) => {
  console.error('FAIL', e.message);
  process.exit(1);
});
