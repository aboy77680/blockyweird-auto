// @story alias: src/videos/<VIDEO> (VIDEO env var). Used by remotion.config.ts and the cloud stills tool.
import path from 'path';
import webpack from 'webpack';
export default (c) => {
  const v = process.env.VIDEO; if (!v) throw new Error('set VIDEO=<folder in src/videos>');
  const full = process.env.REMOTION_LOOK === 'full';   // engine v2: LOOK tier lite (default) | full -> swap engine/chars for engine/chars_full
  const plugins = full ? [...(c.plugins ?? []), new webpack.NormalModuleReplacementPlugin(/(^|\/)chars\/(rig|charparts|faceLight)$/, (r) => { r.request = r.request.replace(/chars\/(rig|charparts|faceLight)$/, 'chars_full/$1'); })] : c.plugins;
  return {...c, plugins, resolve: {...c.resolve, alias: {...(c.resolve?.alias ?? {}), '@story': path.resolve(process.cwd(), 'src/videos', v)}}};
};
