import { describe, expect, it } from 'vitest';
import { checkSlideContent, checkSourcesOnline, fixSpaces } from './validate-slide-content.mjs';

const footer = (n) => `<div class="slide-footer"><span class="footnote"></span><span class="page-number">${n} / 3</span></div>`;

/** 表紙・本文1枚・参考文献の最小のデッキを作る。本文スライドの中身は引数で差し替える */
function deck(bodyInner, { title = 'テスト', extraSlides = '', meta = '<meta name="date" content="2026-11-19"><meta name="emoji" content="🧪">' } = {}) {
  return `<!DOCTYPE html><html><head><title>${title}</title>${meta}</head><body><div class="deck">
    <section class="slide slide--cover"><div class="slide-inner cols-1"><div class="cols-1 cols-1--centered">
      <h1>${title}</h1></div></div></section>
    <section class="slide"><div class="slide-inner cols-1"><h2>本文</h2>${bodyInner}${footer(2)}</div></section>
    ${extraSlides}
    <section class="slide"><div class="slide-inner cols-1"><h2>参考文献</h2>
      <ol class="references"><li><div>出典の例</div></li></ol>${footer(3)}</div></section>
  </div></body></html>`;
}

const rules = (findings, level) => findings.filter((f) => f.level === level).map((f) => f.rule);

describe('checkSlideContent', () => {
  it('規則どおりのデッキは指摘なし', () => {
    const html = deck('<p class="lead">AWS Emulatorは2026年11月11日に公開された</p>');
    expect(checkSlideContent(html)).toEqual([]);
  });

  describe('半角英数字と日本語の間の空白', () => {
    it('英数字の後ろに日本語が続く空白を検出する', () => {
      const findings = checkSlideContent(deck('<p>Docker で起動する</p>'));
      expect(rules(findings, 'NG')).toEqual(['space']);
      expect(findings[0].slide).toBe(2);
    });

    it('日本語の後ろに英数字が続く空白も検出する', () => {
      expect(rules(checkSlideContent(deck('<p>接続先を AWS に向ける</p>')), 'NG')).toEqual(['space', 'space']);
    });

    it('数字と単位の間の空白を検出する', () => {
      expect(rules(checkSlideContent(deck('<p>12,287 件が対象</p>')), 'NG')).toContain('space');
    });

    it('英単語どうしの空白と、中点・括弧の前後は検出しない', () => {
      const html = deck('<p>AWS Emulator・LocalStack・「比較」と HTTPS</p>');
      expect(rules(checkSlideContent(html), 'NG')).toEqual(['space']); // 「と HTTPS」だけが違反
    });

    it('コード例(pre)の中は検査しない', () => {
      const html = deck('<pre class="code-block"><code>const 値 = 1 // 日本語 comment</code></pre>');
      expect(rules(checkSlideContent(html), 'NG')).toEqual([]);
    });

    it('data-keep-space を付けた要素は検査しない', () => {
      const html = deck('<p data-keep-space>AWS Emulator 使ってみた</p>');
      expect(rules(checkSlideContent(html), 'NG')).toEqual([]);
    });

    it('ページ番号と注記が連結しても誤検出しない', () => {
      const html = deck('<p>本文</p>').replace('<span class="footnote"></span>', '<span class="footnote">出典はAWS</span>');
      expect(rules(checkSlideContent(html), 'NG')).toEqual([]);
    });
  });

  describe('日付', () => {
    it.each(['2026-11-19', '2026/11/19', '2026.11.19'])('%s は「YYYY年MM月DD日」にさせる', (date) => {
      expect(rules(checkSlideContent(deck(`<p>公開は${date}</p>`)), 'NG')).toEqual(['date']);
    });

    it('「YYYY年MM月DD日」とバージョン番号は許可する', () => {
      expect(checkSlideContent(deck('<p>2026年11月19日時点でv1.0.515</p>'))).toEqual([]);
    });

    it('コード例の中の日付は許可する', () => {
      const html = deck('<pre class="code-block"><code>observed_at: "2026-10-07T01:00:00Z"</code></pre>');
      expect(rules(checkSlideContent(html), 'NG')).toEqual([]);
    });
  });

  describe('数字の0埋め', () => {
    it.each(['01', '02', '2026年11月05日', '09'])('%s を検出する', (text) => {
      expect(rules(checkSlideContent(deck(`<p>${text}</p>`)), 'NG')).toEqual(['zero-pad']);
    });

    it('0埋めでない数字は許可する', () => {
      const html = deck('<p>0件、0.5秒、10件、v1.02、9:05、2026年11月5日、100%、3,000円</p>');
      expect(checkSlideContent(html)).toEqual([]);
    });

    it('コード例の中は許可する', () => {
      expect(rules(checkSlideContent(deck('<pre class="code-block"><code>id: 007</code></pre>')), 'NG')).toEqual([]);
    });
  });

  describe('出典・参考文献のURL', () => {
    // 出典のURLは参考文献にも載せる(載っていないと source で NG になる)
    const withFootnote = (inner) =>
      deck('<p>本文</p>')
        .replace('<span class="footnote"></span>', `<span class="footnote">${inner}</span>`)
        .replace('<li><div>出典の例</div></li>', '<li><div>出典の例<div class="ref-meta">https://example.org/entry/2025/09/01/080000 https://example.org/a</div></div></li>');

    it('URLに含まれる日付風の文字列は検出しない', () => {
      const html = withFootnote('出典: 技術ブログ <span class="src-url">https://example.org/entry/2025/09/01/080000</span>');
      expect(checkSlideContent(html)).toEqual([]);
    });

    it('URLの外の日付は検出する', () => {
      const html = withFootnote('出典: 2025/09/01の記事 <span class="src-url">https://example.org/a</span>');
      expect(rules(checkSlideContent(html), 'NG')).toEqual(['date']);
    });

    it('URLの直後に日本語が続いても、日本語側は検査する', () => {
      const html = withFootnote('出典: https://example.org/aを参照した。');
      expect(rules(checkSlideContent(html), 'NG')).toEqual(['period']);
    });

    it('出典欄と参考文献の<pre>は検査の回避になるためNG', () => {
      const footnote = withFootnote('出典: <pre class="src-url">https://example.org/a</pre>');
      expect(rules(checkSlideContent(footnote), 'NG')).toEqual(['source-format']);
      const references = deck('<p>本文</p>').replace('<li><div>出典の例</div></li>', '<li><div><pre>https://example.org/a</pre></div></li>');
      expect(rules(checkSlideContent(references), 'NG')).toEqual(['source-format']);
    });
  });

  describe('括弧による説明', () => {
    it.each(['<p>品質保証(QA)を行う</p>', '<p>品質保証（QA）を行う</p>', '<h3>見出し（補足）</h3>'])('%s を検出する', (body) => {
      expect(rules(checkSlideContent(deck(body)), 'NG')).toEqual(['parenthesis']);
    });

    it('コード(code・pre)の中は許可し、HTTPステータスの名称の括弧書きは検出する', () => {
      expect(rules(checkSlideContent(deck('<p>残りはHTTP 501(Not Implemented)を返す</p>')), 'NG')).toEqual(['parenthesis']);
      const html = deck('<p><code>fetch()</code>を呼ぶ</p><pre class="code-block"><code>f(x)</code></pre>');
      expect(rules(checkSlideContent(html), 'NG')).toEqual([]);
    });

    it('出典欄の題名の中の括弧は許可し、題名の外の括弧は検出する', () => {
      const withNote = (note) =>
        deck('<p>本文</p>')
          .replace('<span class="footnote"></span>', `<span class="footnote">${note}</span>`)
          .replace('<li><div>出典の例</div></li>', '<li><div>社名「題名(後編)」</div></li>');
      expect(rules(checkSlideContent(withNote('出典: 社名「題名(後編)」')), 'NG')).toEqual([]);
      expect(rules(checkSlideContent(withNote('出典: 社名「題名(後編)」(抜粋)')), 'NG')).toEqual(['parenthesis']);
    });
  });

  describe('出典と参考文献の一致', () => {
    const withSource = (note, entry = '社名「題名(後編)」<div class="ref-meta">https://example.org/a</div>') =>
      deck('<p>本文</p>')
        .replace('<span class="footnote"></span>', `<span class="footnote"><div>${note}</div></span>`)
        .replace('<li><div>出典の例</div></li>', `<li><div>${entry}</div></li>`);

    it('参考文献と同じ社名・題名・URLなら、題名の括弧があっても指摘しない', () => {
      const html = withSource('出典: 社名「題名(後編)」をもとに整理 <span class="src-url">https://example.org/a</span>');
      expect(checkSlideContent(html)).toEqual([]);
    });

    it('題名の中に「」があっても、外側の「」ごと一致を見る', () => {
      const entry = '社名「「全員品質」の話」<div class="ref-meta">https://example.org/a</div>';
      expect(checkSlideContent(withSource('出典: 社名「「全員品質」の話」 https://example.org/a', entry))).toEqual([]);
      expect(rules(checkSlideContent(withSource('出典: 社名「「全員品質」の話題」 https://example.org/a', entry)), 'NG')).toEqual(['source']);
    });

    it('題名を言い換えると NG', () => {
      const html = withSource('出典: 社名「題名」 https://example.org/a');
      expect(rules(checkSlideContent(html), 'NG')).toEqual(['source']);
    });

    it('社名を言い換えると NG', () => {
      const html = withSource('出典: 別名「題名(後編)」 https://example.org/a');
      expect(rules(checkSlideContent(html), 'NG')).toEqual(['source']);
    });

    it('参考文献にないURLは NG', () => {
      const html = withSource('出典: 社名「題名(後編)」 https://example.org/b');
      expect(rules(checkSlideContent(html), 'NG')).toEqual(['source']);
    });

    it('URLの末尾のスラッシュの違いは同じURLとして扱い、URLの無い注記は対象にしない', () => {
      expect(checkSlideContent(withSource('出典: 社名「題名(後編)」 https://example.org/a/'))).toEqual([]);
      expect(checkSlideContent(withSource('本発表での整理'))).toEqual([]);
    });
  });

  describe('参考文献の題名の照合(ネットワーク)', () => {
    const html = deck('<p>本文</p>').replace(
      '<li><div>出典の例</div></li>',
      '<li><div>社名「題名 ABC」<div class="ref-meta">https://example.org/a</div></div></li><li><div>社名「別の題名」<div class="ref-meta">https://example.org/b</div></div></li>',
    );

    it('ページに題名があれば指摘せず、無い・取得できない・HTML以外は WARN にする', async () => {
      const pages = {
        'https://example.org/a': { contentType: 'text/html', body: '<html><title>x</title><body>題名ＡＢＣ</body></html>' },
        'https://example.org/b': { contentType: 'application/pdf', body: '' },
      };
      const fetchPage = async (url) => pages[url];
      const pdfWithoutTitle = html.replace('社名「別の題名」', '社名');
      expect(await checkSourcesOnline(html, fetchPage)).toMatchObject([{ level: 'WARN', rule: 'source-online', excerpt: 'https://example.org/b' }]);

      pages['https://example.org/a'].body = '<html><body>違う題名</body></html>';
      const findings = await checkSourcesOnline(html, fetchPage);
      expect(findings.map((f) => f.excerpt)).toEqual(['題名 ABC', 'https://example.org/b']);

      // 題名を省略したPDFは指摘しない(上で本文が違うことになった a は、a の指摘だけが残る)
      expect((await checkSourcesOnline(pdfWithoutTitle, fetchPage)).map((f) => f.excerpt)).toEqual(['題名 ABC']);

      const failing = async () => { throw new Error('HTTP 404'); };
      expect((await checkSourcesOnline(html, failing)).map((f) => f.rule)).toEqual(['source-online', 'source-online']);
    });
  });

  describe('AI特有の表現(WARN)', () => {
    it.each(['革新的な手法', '品質が重要だ', '3つのポイント', '速いだけでなく安い', '評価は◎', '公開!'])('%s を検出する', (text) => {
      const findings = checkSlideContent(deck(`<p>${text}</p>`));
      expect(rules(findings, 'NG')).toEqual([]);
      expect(rules(findings, 'WARN').length).toBeGreaterThan(0);
    });

    it('定型の見出しと強調の多用を検出する', () => {
      const html = deck('<p><strong>a</strong><em>b</em><mark>c</mark></p>').replace('<h2>本文</h2>', '<h2>アジェンダ</h2>');
      expect(rules(checkSlideContent(html), 'WARN').sort()).toEqual(['emphasis', 'generic-heading']);
    });

    it('具体的な記述は検出しない', () => {
      expect(checkSlideContent(deck('<p>p95レイテンシは480ms→120ms</p>'))).toEqual([]);
    });
  });

  describe('文体', () => {
    it('句点・敬体・絵文字を検出する', () => {
      const findings = checkSlideContent(deck('<p>終わる。</p><p>対応します</p><p>完了🎉</p>'));
      expect(rules(findings, 'NG').sort()).toEqual(['emoji', 'period', 'polite']);
    });

    it('data-allow-period を付けた要素の句点は許可し、外の句点は検出する', () => {
      const allowed = '<p class="lead" data-allow-period>状況を示す。原因はどれか</p>';
      expect(checkSlideContent(deck(allowed))).toEqual([]);
      expect(rules(checkSlideContent(deck(`${allowed}<p>終わる。</p>`)), 'NG')).toEqual(['period']);
    });

    it('テンプレートの文言の残りを検出する', () => {
      expect(rules(checkSlideContent(deck('<p>見出しを入力</p>')), 'NG')).toEqual(['placeholder']);
    });
  });

  describe('構成', () => {
    const withoutReferences = (html) => html.replace('<ol class="references"><li><div>出典の例</div></li></ol>', '<p>まとめ</p>');

    it('出典を書いたのに最終ページが参考文献でないと NG', () => {
      const html = withoutReferences(deck('<p>本文</p>')).replace('<span class="footnote"></span><span class="page-number">2 / 3', '<span class="footnote">出典: 出典の例</span><span class="page-number">2 / 3');
      expect(rules(checkSlideContent(html), 'NG')).toEqual(['structure']);
    });

    it('出典が無ければ、参考文献が無くても指摘しない', () => {
      expect(checkSlideContent(withoutReferences(deck('<p>本文</p>')))).toEqual([]);
    });

    it('最終ページが参考文献でなくても、本文のフッターの出典は検査する', () => {
      const html = withoutReferences(deck('<p>本文</p>')).replace('<span class="footnote"></span><span class="page-number">2 / 3', '<span class="footnote">出典: 出典の例</span><span class="page-number">2 / 3');
      expect(checkSlideContent(html).map((f) => f.slide)).toContain(3);
    });

    it('<title>と表紙のh1が違うと NG', () => {
      const html = deck('<p>本文</p>').replace('<title>テスト</title>', '<title>別の題</title>');
      expect(rules(checkSlideContent(html), 'NG')).toEqual(['structure']);
    });

    it('高橋メソッド風が3枚以上あると NG', () => {
      const impact = '<section class="slide slide--impact"><div class="slide-inner cols-1"><h1>一言</h1></div></section>';
      const html = deck('<p>本文</p>', { extraSlides: impact.repeat(3) });
      expect(rules(checkSlideContent(html), 'NG')).toEqual(['structure']);
    });

    it('h2の無い通常スライドを検出する', () => {
      const html = deck('<p>本文</p>', { extraSlides: '<section class="slide"><div class="slide-inner"><p>見出し無し</p></div></section>' });
      expect(rules(checkSlideContent(html), 'NG')).toEqual(['structure']);
    });
  });

  describe('具体性・密度の目安(WARN)', () => {
    it('本文が長いスライドを警告する', () => {
      expect(rules(checkSlideContent(deck(`<p>${'あ'.repeat(300)}</p>`)), 'WARN')).toEqual(['density']);
    });

    it('本文中のファイルパスと識別子の多用を警告する', () => {
      const findings = checkSlideContent(deck('<p>lambda/ingest.ts の waitUntilTableExists と createMonitorTable と readDesired</p>'));
      expect(rules(findings, 'WARN').sort()).toEqual(['specificity', 'specificity']);
    });

    it('注記(footnote)のファイルパスは警告しない', () => {
      const html = deck('<p>本文</p>').replace('<span class="footnote"></span>', '<span class="footnote">test/integration/a.test.ts</span>');
      expect(checkSlideContent(html)).toEqual([]);
    });

    it('長いコード例と、コードのスライドが多いデッキを警告する', () => {
      const code = `<pre class="code-block"><code>${Array.from({ length: 12 }, (_, i) => `line${i}`).join('\n')}</code></pre>`;
      const findings = checkSlideContent(deck(code));
      expect(rules(findings, 'WARN')).toEqual(['specificity', 'specificity']);
    });

    it('同じ形式が3枚以上続くと警告する', () => {
      const table = '<section class="slide"><div class="slide-inner"><h2>表</h2><table class="simple-table"><tbody><tr><td>a</td></tr></tbody></table></div></section>';
      const findings = checkSlideContent(deck('<p>本文</p>', { extraSlides: table.repeat(3) }));
      expect(rules(findings, 'WARN')).toEqual(['rhythm']);
    });

    it('数値だけのHTTPステータスは名称の併記を促す', () => {
      expect(rules(checkSlideContent(deck('<p>残りは501を返す</p>')), 'WARN')).toEqual(['status-code']);
      expect(rules(checkSlideContent(deck('<p>残りはHTTP 501を返す</p>')), 'WARN')).toEqual(['status-code']);
      expect(checkSlideContent(deck('<p>残りはHTTP 501 Not Implementedを返す</p>'))).toEqual([]);
    });
  });
});

describe('fixSpaces', () => {
  it('英数字と日本語の間の半角スペースを両方向で削除し、件数を返す', () => {
    const { html, count } = fixSpaces('<p>AWS が 2026年に公開。12,287 件と IAM ポリシー</p>');
    expect(html).toBe('<p>AWSが2026年に公開。12,287件とIAMポリシー</p>');
    expect(count).toBe(5);
  });

  it('英単語どうしの空白・タグ・属性・コード・コメント・script・styleは変えない', () => {
    const source = [
      '<!-- メモ: AWS が -->',
      '<style>.a::after { content: "A あ"; }</style>',
      '<p class="x y" title="AWS が">AWS Emulator と LocalStack</p>',
      '<pre class="code-block"><code>const 値 = 1 // 日本語 comment</code></pre>',
      '<script>const s = "A あ";</script>',
    ].join('\n');
    const { html, count } = fixSpaces(source);
    expect(html).toBe(source.replace('AWS Emulator と LocalStack', 'AWS EmulatorとLocalStack'));
    expect(count).toBe(2);
  });

  it('data-keep-space を付けた要素の中は変えない(入れ子の別要素の後は修正する)', () => {
    const { html, count } = fixSpaces('<h1 data-keep-space>AWS Emulator 使ってみた</h1><p>Docker で起動</p>');
    expect(html).toBe('<h1 data-keep-space>AWS Emulator 使ってみた</h1><p>Dockerで起動</p>');
    expect(count).toBe(1);
  });

  it('修正後は space の指摘が無くなり、再実行しても変わらない', () => {
    const fixed = fixSpaces(deck('<p>Docker で 12,287 件を起動</p>')).html;
    expect(rules(checkSlideContent(fixed), 'NG')).toEqual([]);
    expect(fixSpaces(fixed)).toEqual({ html: fixed, count: 0 });
  });

  it('<title>のテキストも修正する', () => {
    const { html } = fixSpaces('<html><head><title>AWS Emulator 使ってみた</title></head><body></body></html>');
    expect(html).toContain('<title>AWS Emulator使ってみた</title>');
  });
});

describe('メタデータの検証', () => {
  it('発表日・絵文字が無いデッキはNGになる', () => {
    const findings = checkSlideContent(deck('<p>本文</p>', { meta: '' })).filter((f) => f.rule === 'metadata');
    expect(findings).toHaveLength(2);
  });
});
