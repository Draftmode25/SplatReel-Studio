# Publishing SplatReel Studio

The public editor runs at [splatreel.com](https://splatreel.com/). It uses relative asset paths so the same build works at the root of a custom domain.

## Publish a change

Push to `main` after testing. [The Pages workflow](../.github/workflows/pages.yml) installs the locked dependencies, builds both editions and publishes only `dist/`. Follow progress in [Actions](https://github.com/Draftmode25/SplatReel-Studio/actions). In [repository Pages settings](https://github.com/Draftmode25/SplatReel-Studio/settings/pages), the source should be **GitHub Actions**. You can rerun the workflow from Actions without changing files.

For a versioned offline release, run `npm ci`, `npm run build`, `npm test`, `npm run test:sound` and `npm run test:site`. Package `release/SplatReel Studio.html` with the license, third-party notices, sample notice, sound effects notice, LEGAL.md and PRIVACY.md. Create a GitHub release from the tested commit and attach the ZIP. Open the extracted HTML with networking disabled to verify the bundled sample.

## Privacy and monitoring

The public contact, privacy notice and development disclosure live in [LEGAL.md](../LEGAL.md), [PRIVACY.md](../PRIVACY.md) and the [README](../README.md). Update both copies of the disclosure if it changes. The build renders the notices in the editor, standalone file and public HTML pages. The sitemap includes the homepage and both notices.

Only the official HTTPS origin can load the optional measurement frame. Keep the default off, clear cookies on withdrawal and leave enhanced measurement and ad features off. If a purpose or recipient changes, update the notice and consent prompt and change the consent key in both places to request fresh consent. Keep analytics off in forks and test deployments. Never commit account credentials or private verification materials.

Before a change to hosting or measurement, review processing agreements, actual processing locations, transfer safeguards, the applicable legal basis and any requirement for a local representative. Use the [Swiss FDPIC transparency guidance](https://www.edoeb.admin.ch/en/duty-to-provide-information), [cross-border transfer guidance](https://www.edoeb.admin.ch/en/cross-border-transfer-of-personal-data), [EU cookie guidance](https://europa.eu/youreurope/business/growing/digitalising/online-privacy/index_en.htm) and [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/) as starting points. Verify the operator details and scope with qualified local counsel.

## Connect splatreel.com

The site uses GitHub Pages with DNS managed in Cloudflare. The following steps document the setup for recovery. The domain has already been verified on the Draftmode25 account. Record any existing settings first. Preserve email, verification and unrelated subdomain records.

### 1. Verify ownership on GitHub

Sign into **Draftmode25** and open [account Pages settings](https://github.com/settings/pages). Choose **Add a domain** and enter `splatreel.com`. Copy GitHub's exact TXT host and unique value into the DNS dashboard. The host usually starts with `_github-pages-challenge-Draftmode25`. If the dashboard appends your domain automatically, enter just the host portion.

Wait for the TXT record to appear, return to GitHub and click **Verify**. Leave this TXT record in place. See [GitHub's verification instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages).

### 2. Set the address in the repository

In [SplatReel-Studio > Settings > Pages](https://github.com/Draftmode25/SplatReel-Studio/settings/pages), enter `splatreel.com` under **Custom domain** and save. Do this before routing web traffic. The GitHub Actions deployment stores the domain in Pages settings. It needs no CNAME file in the source tree.

### 3. Point the domain at Pages

Set the following web records in the DNS dashboard. In Cloudflare select **DNS only** and leave TTL on Auto. Most providers use `@` or a blank host to mean the bare domain.

| Type | Name | Target |
| --- | --- | --- |
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | draftmode25.github.io |

Replace conflicting parking or redirect records for these two web hosts. Check for old IPv6 records pointing elsewhere. Keep the verification TXT. Avoid wildcard DNS entries. The www target is the GitHub account hostname, with no protocol or repository path. See the [GitHub Pages DNS reference](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) for alternate record types and IPv6.

### 4. Enable HTTPS and check the app

Wait for the Pages DNS check to pass and select **Enforce HTTPS** when available. DNS and certificate provisioning can take up to 24 hours. Open `https://splatreel.com` and `https://www.splatreel.com` in a private window. Both should lead to the editor on the bare domain. Try the sample to check the asset paths.

If this fails, compare the DNS results with the table and check the [latest Pages deployment](https://github.com/Draftmode25/SplatReel-Studio/actions). On Windows, use these commands in PowerShell.

```powershell
Resolve-DnsName splatreel.com -Type A
Resolve-DnsName www.splatreel.com -Type CNAME
Resolve-DnsName _github-pages-challenge-Draftmode25.splatreel.com -Type TXT
```

If you ever disconnect the domain, remove its DNS routing to Pages before releasing the domain assignment on GitHub.
