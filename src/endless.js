// Shows older updates on the home page as the reader gets near the end of the last one.
// The list of links stays in the page for readers without JavaScript and for when loading fails.
const earlier = document.querySelector('.earlier')

if (earlier) {
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) void showNext()
    },
    { rootMargin: '1500px 0px' },
  )

  async function showNext() {
    // Pause while loading. Observing again reports the new position, so short updates fill the page.
    observer.disconnect()
    const item = earlier.querySelector('li')
    try {
      const response = await fetch(item.querySelector('a').href)
      if (!response.ok) throw new Error(`${response.url}: ${response.status}`)
      const page = new DOMParser().parseFromString(await response.text(), 'text/html')
      const article = page.querySelector('article')
      // The same project can be in several updates, so its id would no longer be unique here.
      for (const section of article.querySelectorAll('[id]')) section.removeAttribute('id')
      earlier.insertAdjacentHTML('beforebegin', article.outerHTML)
    } catch (error) {
      console.error(error)
      earlier.classList.remove('loading')
      return
    }
    item.remove()
    if (earlier.querySelector('li')) observer.observe(earlier)
    else earlier.remove()
  }

  earlier.classList.add('loading')
  observer.observe(earlier)
}
