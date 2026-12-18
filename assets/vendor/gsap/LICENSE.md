# GSAP licence notice

Files in this folder, copied unchanged from the npm package `gsap@3.15.1` (`dist/`), apart from the removed `sourceMappingURL` comment:

| File | SHA-256 |
| --- | --- |
| `gsap.min.js` | `3d1bea374ab1b703cc5c4105358eec63c4465efdc573931dc116e34a0a190c1b` |
| `ScrollTrigger.min.js` | `b5bb360661f478f0ff6ffa11500d8ce5e2b6aaf6f7288237cdca3aac9548035a` |

The package's `package.json` gives the licence as:

> Standard 'no charge' license: https://gsap.com/standard-license.

The package's README says:

> GreenSock's standard "no charge" license can be viewed at https://gsap.com/standard-license.
>
> Copyright (c) 2008-2026, GreenSock. All rights reserved.

Each file keeps its own header:

```
@license Copyright 2026, GreenSock. All rights reserved.
Subject to the terms at https://gsap.com/standard-license.
@author: Jack Doyle, jack@greensock.com
```

The npm package does not ship the full licence text, so it is not copied here. Read it at https://gsap.com/standard-license before changing how these files are used.

The files are vendored because the site's Content-Security-Policy allows scripts from this origin only. To update, run `npm pack gsap@3`, copy the two files from `dist/`, and update the version and hashes above.
