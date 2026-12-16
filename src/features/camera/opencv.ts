// Its own module so callers reach OpenCV through `import('./opencv')`: the package's default
// export is a Promise (the wasm runtime starting up), and a module namespace must never expose it.
import cvModule from '@techstark/opencv-js'

export type CV = Awaited<typeof cvModule>

/** Resolves once the OpenCV.js runtime (wasm) is initialised. */
export const ready = async (): Promise<CV> => await cvModule
