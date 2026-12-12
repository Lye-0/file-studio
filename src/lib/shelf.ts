// Results created on demand may be different File instances even when unchanged.
// Compare only same-name, same-size candidates, in bounded chunks.
async function equal(a: File, b: File) {
  if (a === b) return true;
  const chunk = 256 * 1024;
  for (let offset = 0; offset < a.size; offset += chunk) {
    const x = new Uint8Array(
      await a.slice(offset, offset + chunk).arrayBuffer(),
    );
    const y = new Uint8Array(
      await b.slice(offset, offset + chunk).arrayBuffer(),
    );
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  }
  return true;
}
export async function shelfAddition(existing: File[], batch: File[]) {
  const added: File[] = [],
    selected = new Set<File>();
  for (const file of batch) {
    let match: File | undefined;
    for (const item of [...existing, ...added]) {
      if (
        item.name === file.name &&
        item.size === file.size &&
        (await equal(item, file))
      ) {
        match = item;
        break;
      }
    }
    if (!match) added.push(file);
    selected.add(match ?? file);
  }
  return { added, selected: [...selected] };
}
