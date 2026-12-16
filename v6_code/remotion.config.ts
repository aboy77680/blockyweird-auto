import {Config} from '@remotion/cli/config';
import path from 'path';
import webpack from 'webpack';
// Mac: use the GPU (Metal). Other systems keep Remotion's default.
if (process.platform === 'darwin') Config.setChromiumOpenGlRenderer('angle');
// @story = src/videos/<VIDEO> (render.command sets VIDEO).
// LIGHT: REMOTION_LOOK=lite (default) | full. "full" swaps engine/chars for engine/chars_full (face light + brush line weight).
Config.overrideWebpackConfig((c) => {
  const v = process.env.VIDEO || '01_example';
  const full = process.env.REMOTION_LOOK === 'full';
  const def = new webpack.DefinePlugin({
    'process.env.REMOTION_FAST': JSON.stringify(process.env.REMOTION_FAST || '0'),
    'process.env.REMOTION_W': JSON.stringify(process.env.REMOTION_W || '1080'),
    'process.env.REMOTION_H': JSON.stringify(process.env.REMOTION_H || '1920'),
  });
  const plugins = [
    ...(c.plugins ?? []),
    def,
    ...(full ? [new webpack.NormalModuleReplacementPlugin(/(^|\/)chars\/(rig|charparts|faceLight)$/, (r: any) => { r.request = r.request.replace(/chars\/(rig|charparts|faceLight)$/, 'chars_full/$1'); })] : []),
  ];
  return {...c, plugins, resolve: {...c.resolve, alias: {...(c.resolve?.alias ?? {}), '@story': path.resolve(process.cwd(), 'src/videos', v)}}};
});
