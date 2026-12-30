import { type PropsWithChildren } from 'react';
import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';

// Same route geometry and palette as the launcher icon; CSS owns the web theme.
const faviconSvg = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">',
  '<style>.base{fill:#165745}.mark{stroke:#F9F3E6}.start{fill:#F9F3E6}.hole{fill:#165745}.destination{fill:#F2B777}@media(prefers-color-scheme:dark){.base,.hole{fill:#122820}.mark{stroke:#C8E8CF}.start{fill:#C8E8CF}}</style>',
  '<rect class="base" width="100" height="100" rx="22.5"/>',
  '<path class="mark" d="M34 27V75M34 55C34 35 70 36 70 56V75" stroke-width="9.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  '<circle class="start" cx="34" cy="25.5" r="8.7"/><circle class="hole" cx="34" cy="25.5" r="3.6"/><circle class="destination" cx="70" cy="75" r="7.4"/>',
  '</svg>',
].join('');

const faviconHref = `data:image/svg+xml,${encodeURIComponent(faviconSvg)}`;

export default function Root({ children }: PropsWithChildren) {
  // Expo SDK 58 streaming prerender passes the RN Web style registry and
  // client entry/chunk tags through the server document context. Omitting
  // these produces inert static HTML, even when the export command succeeds.
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta content="width=device-width, initial-scale=1, shrink-to-fit=no" name="viewport" />
        <ScrollViewStyleReset />
        <style>{'html,body{background:#F6F4ED;color-scheme:light dark}@media(prefers-color-scheme:dark){html,body{background:#111C18}}'}</style>
        <link href={faviconHref} rel="icon" type="image/svg+xml" />
        {headNodes}
      </head>
      <body {...bodyAttributes}>{children}{bodyNodes}</body>
    </html>
  );
}
