# kimtakong.github.io

Academic homepage of Takhyeong Kim (Pusan National University, BAELAB).
Live at <https://kimtakong.github.io>.

Built with Jekyll on the [AcadHomepage](https://github.com/RayeRen/acad-homepage.github.io) template (MIT License, see `LICENSE`).

## Pages

- `/` the portfolio (`_pages/home.html`, layout `_layouts/portfolio.html`, sections in `_includes/home/`)
- `/cv.html` the full record in the earlier design (`_pages/cv.md`), also printed as `files/Takhyeong_Kim_CV.pdf`

## Editing

- `_data/records.yml` the record table and the container yard on the first screen; one entry adds one row and one box
- `_data/works.yml` the three selected studies
- `_data/profile.yml` education, experience, skills
- `_pages/cv.md` the CV page
- `_config.yml` site title, author profile and links
- `images/`, `files/` pictures and attachments

A new record goes into both `_data/records.yml` and `_pages/cv.md`.

### After changing the CV page, print the PDF again

1. Open <https://kimtakong.github.io/cv.html> in Chrome and press Ctrl+P.
2. Destination: Save as PDF. Paper: A4. Background graphics: on. Headers and footers: off.
3. Save it over `files/Takhyeong_Kim_CV.pdf`, then correct `pages` and `size` in `_pages/home.html`.

### Look of the home page

- `assets/css/home-tokens.css` colours, sizes, spacing (an Astryx theme resolved to plain CSS)
- `assets/css/home.css` layout
- `assets/js/yard.js` the container yard, `assets/js/home.js` filter, lightbox, links
- `assets/fonts/portfolio-*.woff2` hold only the letters used on the page; newer letters load from the web font CDNs
- Licences of the borrowed parts: `assets/THIRD_PARTY_NOTICES.txt`

## Local preview

```bash
bundle install
bundle exec jekyll serve   # http://localhost:4000
```

## Google Scholar citations

`.github/workflows/google_scholar_crawler.yaml` fetches citation counts daily into the `google-scholar-stats` branch.
It needs the repository secret `GOOGLE_SCHOLAR_ID`:

```bash
gh secret set GOOGLE_SCHOLAR_ID --repo kimtakong/kimtakong.github.io
```
