// Registers the video chosen by the VIDEO env var (render.command asks). Story = src/videos/<VIDEO>/.
import {Composition} from 'remotion';
import {Video, TOTAL} from './engine/render/Video';
const W = Number(process.env.REMOTION_W || 1080);
const H = Number(process.env.REMOTION_H || 1920);
export const Root = () => (<>
  <Composition id="Video" component={Video} durationInFrames={TOTAL} fps={30} width={W} height={H} />
  <Composition id="Preview" component={Video} durationInFrames={TOTAL} fps={30} width={Math.round(W / 2)} height={Math.round(H / 2)} />
</>);
