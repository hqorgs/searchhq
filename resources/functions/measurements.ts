/** How the recorded benchmarks are written on the page. */

export function wholeNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US')
}

/** Milliseconds as the harness prints them in its tables. */
export function twoDigits(value: number): string {
  return value < 1 ? value.toFixed(2) : value < 1000 ? value.toFixed(1) : wholeNumber(value)
}

/** A time in milliseconds, or in seconds from one second up. */
export function milliseconds(value: number): string {
  if (value >= 1000)
    return `${(value / 1000).toFixed(1)} s`
  return `${value < 10 ? value.toFixed(2) : value < 100 ? value.toFixed(1) : wholeNumber(value)} ms`
}

export function fileSize(bytes: number): string {
  const megabytes = bytes / (1024 ** 2)
  return megabytes >= 1024 ? `${(megabytes / 1024).toFixed(2)} GB` : `${megabytes < 10 ? megabytes.toFixed(1) : Math.round(megabytes)} MB`
}

/** How many times larger one number is than another, such as 17× or 3.2×. */
export function timesLarger(larger: number, smaller: number): string {
  const times = larger / smaller
  return `${times < 9.95 ? times.toFixed(1) : wholeNumber(times)}×`
}
