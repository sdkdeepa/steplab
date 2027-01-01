summary: A small test codelab for StepLab's CLaaT converter. Build a quote card web page with HTML, CSS and JavaScript.
id: quote-card
categories: web, beginner
tags: web
status: Draft
authors: StepLab Tests
Feedback Link: https://github.com/sdkdeepa/steplab/issues

# Build a Quote Card Web Page

## Overview
Duration: 0:02:00

In this codelab you'll build a small web page that shows a quote and changes it when you click a button.

### What you'll learn
- How an HTML page, a CSS file and a JavaScript file work together
- How to **serve a page locally** and open it in your browser
- How to make a button change the page

### What you'll build

![The finished quote card page](img/finished-page.png)

### What you'll need
- A laptop with Chrome, Edge, Firefox or Safari
- [Node.js](https://nodejs.org) 18 or newer
- A code editor, like VS Code or Antigravity IDE

<aside class="negative">
<strong>This is a test codelab.</strong> It exists to check that StepLab converts Google CLaaT codelabs correctly. Every kind of content CLaaT makes appears at least once.
</aside>

## Step 1 · Set up your folder
Duration: 0:05:00

1. Open a terminal.
2. Make a folder for the project and go into it.
3. Start a small local web server.

```bash
mkdir quote-card && cd quote-card
npx serve .
```

You should see something like this:

![A terminal serving the folder](img/terminal-serve.png)

<aside class="positive">
<strong>Tip:</strong> Leave this terminal open. The server keeps running while you work, and refreshing the browser shows your latest changes.
</aside>

## Step 2 - Write the HTML
Duration: 0:06:00

Create a file called `index.html` in the folder and add:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Quote Card</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main class="card">
    <p id="quote">Simple things, done well.</p>
    <p id="who">A wise teacher</p>
    <button id="next">New quote</button>
  </main>
  <script src="app.js"></script>
</body>
</html>
```

Your editor should look like this:

![index.html open in a code editor](img/editor-index-html.png)

## Step 3 - Style it with CSS
Duration: 0:05:00

Create `style.css`:

```css
body {
  font-family: system-ui, sans-serif;
  display: grid;
  place-items: center;
  min-height: 100vh;
  background: #f4f6f8;
}
.card {
  background: white;
  padding: 32px 40px;
  border-radius: 22px;
  text-align: center;
}
#next {
  background: #e8251a;
  color: white;
  border: 0;
  border-radius: 999px;
  padding: 12px 24px;
}
```

| Property | What it does |
| --- | --- |
| `display: grid` with `place-items: center` | Puts the card in the middle of the page |
| `border-radius` | Rounds the corners |
| `#next` | Styles only the button with `id="next"` |

## Step 4 - Add the button
Duration: 0:06:00

Create `app.js`:

```javascript
const quotes = [
  ['Simple things, done well.', 'A wise teacher'],
  ['Small steps add up.', 'Someone patient'],
  ['Make it work, then make it nice.', 'A builder'],
]
let i = 0
document.getElementById('next').addEventListener('click', () => {
  i = (i + 1) % quotes.length
  document.getElementById('quote').textContent = quotes[i][0]
  document.getElementById('who').textContent = quotes[i][1]
})
```

Here's how the three files work together:

![Three files, one page](img/three-files.png)

<aside class="negative">
<strong>Check the file names.</strong> The page looks for exactly <code>style.css</code> and <code>app.js</code>. A typo means no style or a button that does nothing.
</aside>

## Step 5 - Check your work
Duration: 0:03:00

Refresh [http://localhost:3000](http://localhost:3000) and click **New quote**. The quote changes each time:

![The page after clicking New quote](img/new-quote.png)

- [x] The card sits in the middle of the page
- [x] The button is red and rounded
- [x] Clicking it changes the quote

## Troubleshooting
Duration: 0:02:00

| Problem | Fix |
| --- | --- |
| The page has no style | Check that `style.css` is in the same folder as `index.html` |
| The button does nothing | Open the browser console and look for a red error |
| `npx: command not found` | Install Node.js 18 or newer, then open a new terminal |

That's it. You built a quote card. *Made as a StepLab test codelab.*
