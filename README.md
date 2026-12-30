# Your Site

A static website: a landing page plus a scientific calculator. Plain HTML, CSS and
JavaScript — no build step, no dependencies.

## What is in here

```
site/
├── index.html          the landing page (this is what GitHub serves at the root)
├── calculator.html     the scientific calculator
├── .nojekyll           tells GitHub Pages to skip Jekyll processing
├── css/
│   ├── style.css       shared tokens, nav, footer, buttons, reveal animation
│   ├── landing.css     landing page only
│   └── calculator.css  calculator only
└── js/
    ├── reveal.js       fade sections in on scroll
    └── calculator.js   tokenizer, parser, keypad and keyboard handling
```

## Deploy on GitHub Pages

1. Create a repository on GitHub.
2. Upload **the contents of this folder** — not the folder itself. GitHub must find
   `index.html` at the top level, otherwise the root URL 404s.
3. Commit.
4. Go to **Settings → Pages**.
5. Under *Build and deployment*, set *Source* to **Deploy from a branch**, choose
   your branch (usually `main`) and the `/ (root)` folder. Save.
6. Wait a minute, then open the URL GitHub shows you.

Your site will be at `https://<username>.github.io/<repo>/`.

> If you want the site at the bare root `https://<username>.github.io/`, name the
> repository `<username>.github.io` instead.

## Editing

- **Colours** — the `:root` block at the top of `css/style.css`. Change `--accent`
  and every accent across both pages follows.
- **Landing copy** — the text inside `index.html`.
- **Calculator keys** — the `<button>` list in `calculator.html`. Each button needs
  a `data-insert` value (what gets typed) or a `data-action` (what it does).

## Calculator notes

- `DEG` / `RAD` switches how `sin`, `cos` and `tan` read their input, and how
  `sin⁻¹`, `cos⁻¹`, `tan⁻¹` return theirs.
- `ANS` reuses the last answer.
- Percent is postfix: `50%` is `0.5`, and `200*50%` is `100`.
- `^` is right-associative, so `2^3^2` is `2^(3^2)` = 512, and `-2^2` is `-4`.
- Implicit multiplication works: `2pi`, `3(4+1)` and `2sin(30)` are accepted.

## Other hosts

The same folder works unchanged on Netlify, Cloudflare Pages or Vercel — drag and
drop it, or point the build at the folder with no build command.
