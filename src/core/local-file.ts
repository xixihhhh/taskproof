import { lstatSync, realpathSync } from 'node:fs'
import { isAbsolute, join, relative, sep } from 'node:path'

// Reject links in *every* component. Never turn a CLI string into a URL,
// a package specifier or a path relative to an untrusted task document.
export function workspaceFile(root: string, file: string, extensions: string[], limit: number) {
  const parts = file.replace(/^\.\//,'').split('/')
  if (!extensions.some(ext => file.endsWith(ext)) || isAbsolute(file) || file.length > 1024 ||
      /[\\:%?*#\x00-\x1f\x7f]/.test(file) || parts.some(s => !s || s === '..' || s === '.'))
    throw new Error('Expected a relative local '+extensions.join(' or ')+' file within the working directory')
  const base = realpathSync(root)
  let path = base
  for (const [index, part] of parts.entries()) {
    path = join(path,part)
    const stat = lstatSync(path)
    if (stat.isSymbolicLink()) throw new Error('Symbolic links are not allowed')
    if (index === parts.length-1) {
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit) throw new Error('Expected one regular file within the size limit')
    } else if (!stat.isDirectory()) throw new Error('Expected a directory')
  }
  const real = realpathSync(path)
  const inside = relative(base,real)
  if (!inside || inside === '..' || inside.startsWith('..'+sep) || isAbsolute(inside))
    throw new Error('File outside the working directory')
  return real
}
