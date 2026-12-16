// Its own module so callers can `import()` it: the OpenCV.js object has a `then`, and awaiting a
// module namespace that exposes it throws. Here it is only reached through `ready()`.
import cvModule from '@techstark/opencv-js'

export type CV = typeof cvModule

/** Resolves once the OpenCV.js runtime (wasm) is initialised. */
export async function ready(): Promise<CV> {
  const cv = cvModule as CV | Promise<CV>
  if (cv instanceof Promise) return await cv
  if ((cv as { Mat?: unknown }).Mat) return cv
  return await new Promise<CV>((resolve) => {
    ;(cv as { onRuntimeInitialized?: () => void }).onRuntimeInitialized = () => resolve(cv)
  })
}
