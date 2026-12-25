import Journey from "./journey";
import { readDashboard } from "./dashboard-template";

export default async function Home() {
  const html = await readDashboard();
  const symbols = html.match(/<svg class="symbols"[^>]*>[\s\S]*?<\/svg>/)?.[0];
  return <>
    <link rel="stylesheet" href="/dashboard/assets/styles.css" precedence="dashboard"/>
    <div hidden dangerouslySetInnerHTML={{ __html: symbols || "" }}/>
    <Journey/>
  </>;
}
