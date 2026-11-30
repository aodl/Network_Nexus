export function supportsThumbnails(value) {
  return value?.version === 1 && Array.isArray(value.modes) && value.modes.length === 2
    && value.modes.includes('full') && value.modes.includes('thumbnail');
}
