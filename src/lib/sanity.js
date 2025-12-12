import { createClient } from '@sanity/client';
import imageUrlBuilder from '@sanity/image-url';

export const client = createClient({
  projectId: 'sngse1jt', // ඔයාගේ Project ID එක
  dataset: 'production',
  apiVersion: '2023-05-03',
  useCdn: false, // අපි ලියන දේවල් එවලෙම බලාගන්න ඕන නිසා false දාන්න
  token: import.meta.env.VITE_SANITY_TOKEN, // <--- මෙන්න මේකයි වැදගත්ම දේ!
  ignoreBrowserTokenWarning: true // Browser එකේ token පාවිච්චි කරන නිසා එන warning එක නවත්තන්න
});

const builder = imageUrlBuilder(client);

export function urlFor(source) {
  if (!source) return null;
  return builder.image(source);
}