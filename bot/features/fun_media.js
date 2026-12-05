const SOURCES = {
  joke: 'https://v2.jokeapi.dev/joke/Any?safe-mode&type=single,twopart',
  meme: 'https://meme-api.com/gimme/wholesomememes',
  cat: 'https://api.thecatapi.com/v1/images/search',
  dog: 'https://dog.ceo/api/breeds/image/random'
};
const ALLOWED_HOSTS = new Set(['v2.jokeapi.dev','i.redd.it','i.imgflip.com','preview.redd.it','api.thecatapi.com','images.dog.ceo','images.dog.ceo']);

async function getJson(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': 'NEXUS-Discord-Bot/1.2 (+https://discord.com)' },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error(`Media provider returned ${response.status}`);
  return response.json();
}
function safeImageUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ALLOWED_HOSTS.has(url.hostname) ? url.toString() : null;
  } catch { return null; }
}

export async function getJoke() {
  const data = await getJson(SOURCES.joke);
  if (data.error) throw new Error('Joke provider did not return a joke.');
  const text = data.type === 'twopart' ? `${data.setup}\n\n${data.delivery}` : data.joke;
  if (!text || text.length > 1800) throw new Error('Joke provider returned invalid content.');
  return text;
}
export async function getMeme() {
  const data = await getJson(SOURCES.meme);
  const image = safeImageUrl(data.url);
  if (!image || data.nsfw || data.spoiler || !String(data.subreddit || '').toLowerCase().includes('wholesome')) {
    throw new Error('No suitable safe meme was returned.');
  }
  return { title: String(data.title || 'Wholesome meme').slice(0, 250), image, permalink: safeImageUrl(data.postLink) ? data.postLink : null };
}
export async function getAnimalImage(kind) {
  if (kind === 'cat') {
    const data = await getJson(SOURCES.cat);
    const image = safeImageUrl(data?.[0]?.url);
    if (!image) throw new Error('Cat image provider returned an invalid image.');
    return image;
  }
  if (kind === 'dog') {
    const data = await getJson(SOURCES.dog);
    const image = safeImageUrl(data?.message);
    if (!image) throw new Error('Dog image provider returned an invalid image.');
    return image;
  }
  throw new Error('Unsupported animal image type.');
}
export function chooseRandom(options) {
  const choices = options.map(x => x.trim()).filter(Boolean).slice(0, 20);
  if (choices.length < 2) throw new Error('Provide at least two choices separated by commas.');
  return choices[Math.floor(Math.random() * choices.length)];
}
export function rollDice(sides = 6, count = 1) {
  if (!Number.isInteger(sides) || sides < 2 || sides > 1000) throw new Error('Dice sides must be between 2 and 1000.');
  if (!Number.isInteger(count) || count < 1 || count > 10) throw new Error('You can roll between 1 and 10 dice.');
  const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
  return { rolls, total: rolls.reduce((sum, n) => sum + n, 0) };
}
