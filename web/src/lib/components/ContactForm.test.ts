import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import ContactForm from './ContactForm.svelte';
import { tick } from 'svelte';
import '@testing-library/jest-dom/vitest';

const submitContact = vi.fn();
const checkEmailDomain = vi.fn();

vi.mock('$lib/client/backendClient', () => ({
  createBackendClient: () => ({ submitContact, checkEmailDomain })
}));

describe('お問い合わせフォーム', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('location', { assign: vi.fn() });
    checkEmailDomain.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // ドメイン確認(debounce)が終わるまで進め、送信できる状態にする
  const fillForm = async () => {
    vi.useFakeTimers();
    fireEvent.input(screen.getByRole('textbox', { name: '氏名（必須）' }), { target: { value: '氏名' } });
    fireEvent.input(screen.getByRole('textbox', { name: 'メールアドレス（必須）' }), { target: { value: 'user@example.com' } });
    fireEvent.input(screen.getByRole('textbox', { name: '本文（必須）' }), { target: { value: '本文' } });
    await vi.advanceTimersByTimeAsync(800);
    vi.useRealTimers();
  };

  it('適切にレンダリングされる', () => {
    render(ContactForm);

    expect(screen.getByRole('textbox', { name: '氏名（必須）' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'メールアドレス（必須）' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: '本文（必須）' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '送信' })).toBeInTheDocument();

    const honeyPot = screen.getByRole('checkbox', { hidden: true, name: '私はロボットです' });
    expect(honeyPot.closest('.hidden')).toBeTruthy();
  });

  it('適切な値を送信したときに送信完了画面へ移動する', async () => {
    submitContact.mockResolvedValue({ errors: {} });
    render(ContactForm);
    await fillForm();

    await fireEvent.click(screen.getByRole('button', { name: '送信' }));

    await waitFor(() => {
      expect(window.location.assign).toHaveBeenCalledWith('/contact/complete');
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(submitContact).toHaveBeenCalledWith({
      name: '氏名',
      email: 'user@example.com',
      text: '本文',
      imRobot: false
    });
  });

  it('バックエンドがエラーを返したときにエラーメッセージが表示される', async () => {
    submitContact.mockResolvedValue({
      errors: {
        name: '氏名は必須です',
        email: 'メールアドレスは必須です',
        text: '本文は必須です'
      }
    });
    render(ContactForm);
    await fillForm();

    await fireEvent.click(screen.getByRole('button', { name: '送信' }));

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent('氏名は必須です');
      expect(alert).toHaveTextContent('メールアドレスは必須です');
      expect(alert).toHaveTextContent('本文は必須です');
    });
  });

  it('送信が回数の上限を超えたら、送信できなくする', async () => {
    submitContact.mockResolvedValue('rate-limited');
    render(ContactForm);
    await fillForm();

    await fireEvent.click(screen.getByRole('button', { name: '送信' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('送信できません');
    });
    expect(screen.getByRole('button', { name: '送信' })).toBeDisabled();
    expect(window.location.assign).not.toHaveBeenCalled();
  });

  it('送信中は送信ボタンのテキストが変化する', async () => {
    let resolveSubmit: (value: { errors: Record<string, string> }) => void;
    submitContact.mockReturnValue(
      new Promise((resolve) => {
        resolveSubmit = resolve;
      })
    );
    render(ContactForm);
    await fillForm();

    const submitButton = screen.getByRole('button', { name: '送信' });
    await fireEvent.click(submitButton);
    expect(screen.getByRole('button', { name: '送信中…' })).toBeDisabled();

    resolveSubmit!({ errors: {} });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '送信' })).toBeInTheDocument();
    });
  });

  it('空文字列を送信しようとしたときにrequired属性によるバリデーションが機能する', async () => {
    render(ContactForm);

    const submitButton = screen.getByRole('button', { name: '送信' });
    fireEvent.click(submitButton);

    const nameInput = screen.getByRole('textbox', { name: '氏名（必須）' });
    const emailInput = screen.getByRole('textbox', { name: 'メールアドレス（必須）' });
    const textArea = screen.getByRole('textbox', { name: '本文（必須）' });

    expect(nameInput).toBeRequired();
    expect(emailInput).toBeRequired();
    expect(textArea).toBeRequired();
    expect(submitContact).not.toHaveBeenCalled();
  });

  it('値が適切に更新される', async () => {
    render(ContactForm);

    const nameInput = screen.getByRole('textbox', { name: '氏名（必須）' });
    const emailInput = screen.getByRole('textbox', { name: 'メールアドレス（必須）' });
    const textArea = screen.getByRole('textbox', { name: '本文（必須）' });

    fireEvent.input(nameInput, { target: { value: '氏名' } });
    fireEvent.input(emailInput, { target: { value: 'user@example.com' } });
    fireEvent.input(textArea, { target: { value: '本文' } });
    await tick();

    expect(nameInput).toHaveValue('氏名');
    expect(emailInput).toHaveValue('user@example.com');
    expect(textArea).toHaveValue('本文');
  });

  it('必須の項目がそろい、ドメインを確認できるまで、送信できない', async () => {
    render(ContactForm);
    const button = () => screen.getByRole('button', { name: '送信' });
    expect(button()).toBeDisabled();

    await fillForm();
    expect(button()).toBeEnabled();

    for (const name of ['氏名（必須）', '本文（必須）', 'メールアドレス（必須）']) {
      const input = screen.getByRole('textbox', { name });
      const value = (input as HTMLInputElement).value;
      await fireEvent.input(input, { target: { value: '' } });
      expect(button()).toBeDisabled();
      await fireEvent.input(input, { target: { value } });
      expect(button()).toBeEnabled();
    }
  });

  it.each([
    ['氏名（必須）', '氏名を入力してください。'],
    ['メールアドレス（必須）', 'メールアドレスを入力してください。'],
    ['本文（必須）', '本文を入力してください。']
  ])('%s が空のときは、欄を離れた後と入力を消した後にエラーを表示する', async (name, message) => {
    render(ContactForm);
    const input = screen.getByRole('textbox', { name });
    expect(screen.queryByText(message)).not.toBeInTheDocument();

    await fireEvent.blur(input);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.className).toMatch(/(input|textarea)-error/);

    await fireEvent.input(input, { target: { value: 'a' } });
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'false');

    await fireEvent.input(input, { target: { value: ' ' } });
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it('送信に成功した後は、空欄のエラーを表示しない', async () => {
    submitContact.mockResolvedValue({ errors: {} });
    render(ContactForm);
    await fillForm();

    await fireEvent.click(screen.getByRole('button', { name: '送信' }));

    await waitFor(() => expect(window.location.assign).toHaveBeenCalled());
    expect(screen.queryByText(/を入力してください/)).not.toBeInTheDocument();
  });

  it('送信に成功したら、入力を消して送信できなくする', async () => {
    submitContact.mockResolvedValue({ errors: {} });
    render(ContactForm);
    await fillForm();

    await fireEvent.click(screen.getByRole('button', { name: '送信' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '送信' })).toBeDisabled();
    });
    expect(screen.getByRole('textbox', { name: '本文（必須）' })).toHaveValue('');
  });

  describe('メールアドレスのドメインの確認', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const warning = 'このドメインはメールを受け取れないようです';
    const email = () => screen.getByRole('textbox', { name: 'メールアドレス（必須）' });
    const button = () => screen.getByRole('button', { name: '送信' });
    const type = (value: string) => fireEvent.input(email(), { target: { value } });
    const wait = (ms = 800) => vi.advanceTimersByTimeAsync(ms);
    const commit = async (value: string) => {
      await type(value);
      await wait();
    };
    const fillOthers = async () => {
      await fireEvent.input(screen.getByRole('textbox', { name: '氏名（必須）' }), { target: { value: '氏名' } });
      await fireEvent.input(screen.getByRole('textbox', { name: '本文（必須）' }), { target: { value: '本文' } });
    };
    const expectError = (message: string) => {
      expect(screen.getByText(message, { exact: false })).toHaveClass('text-error');
      expect(email()).toHaveClass('input-error');
      expect(email()).toHaveAttribute('aria-invalid', 'true');
    };

    it('入力が800ms止まってから、ドメインだけを1回送る', async () => {
      render(ContactForm);
      await type('user@example.co');
      await wait(799);
      await type('user@example.com');
      await wait(799);
      expect(checkEmailDomain).not.toHaveBeenCalled();

      await wait(1);
      expect(checkEmailDomain).toHaveBeenCalledExactlyOnceWith('example.com');
    });

    it('入力欄を離れても、確認は送らない', async () => {
      render(ContactForm);
      await type('user@example.com');
      await fireEvent.blur(email());
      await fireEvent.change(email());
      expect(checkEmailDomain).not.toHaveBeenCalled();
    });

    it('受け取れないドメインはエラーにして、送信できなくする', async () => {
      checkEmailDomain.mockResolvedValue(false);
      render(ContactForm);
      await fillOthers();
      await commit('user@example.com');

      await waitFor(() => expectError(warning));
      expect(button()).toBeDisabled();
    });

    it('形式が正しくないアドレスは送らずにエラーにし、入力を再開したら消す', async () => {
      render(ContactForm);
      await commit('user@example');
      expect(checkEmailDomain).not.toHaveBeenCalled();
      expectError('メールアドレスの形式が正しくありません。');

      await type('user@example.');
      expect(screen.queryByText('メールアドレスの形式が正しくありません。')).not.toBeInTheDocument();
    });

    it('確認できないときはエラーにして、再確認できる', async () => {
      checkEmailDomain.mockResolvedValueOnce(null).mockResolvedValueOnce(true);
      render(ContactForm);
      await fillOthers();
      await commit('user@example.com');

      await waitFor(() => expectError('ドメインを確認できませんでした。'));
      expect(button()).toBeDisabled();

      await fireEvent.click(screen.getByRole('button', { name: '再確認する' }));
      await waitFor(() => expect(button()).toBeEnabled());
      expect(email()).not.toHaveClass('input-error');
      expect(submitContact).not.toHaveBeenCalled();
    });

    it('確認中はloadingアイコンを表示し、成功したら入力欄をsuccessにする', async () => {
      let resolve: (deliverable: boolean) => void;
      checkEmailDomain.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
      render(ContactForm);
      await commit('user@example.com');
      expect(screen.getByTestId('email-checking')).toBeInTheDocument();
      expect(email()).not.toHaveClass('input-success');

      resolve!(true);
      await waitFor(() => expect(email()).toHaveClass('input-success'));
      expect(screen.queryByTestId('email-checking')).not.toBeInTheDocument();

      await type('user@example');
      expect(email()).not.toHaveClass('input-success');
    });

    it('打ち間違いの候補を表示し、送信は止めない', async () => {
      render(ContactForm);
      await fillOthers();
      await type('user@gmial.com');
      expect(screen.queryByRole('button', { name: '修正する' })).not.toBeInTheDocument();

      await wait();
      expect(screen.getByRole('status')).toHaveTextContent('もしかして user@gmail.com ですか？');
      await waitFor(() => expect(button()).toBeEnabled());
    });

    it('「修正する」で書き換え、送信せずにドメインを確認し直す', async () => {
      render(ContactForm);
      await commit('user@gmial.com');

      await fireEvent.click(screen.getByRole('button', { name: '修正する' }));

      expect(email()).toHaveValue('user@gmail.com');
      expect(checkEmailDomain).toHaveBeenLastCalledWith('gmail.com');
      expect(screen.queryByRole('button', { name: '修正する' })).not.toBeInTheDocument();
      expect(submitContact).not.toHaveBeenCalled();
    });

    it('確認済みのドメインは送り直さない', async () => {
      render(ContactForm);
      await commit('a@example.com');
      await waitFor(() => expect(email()).toHaveClass('input-success'));
      await commit('b@example.com');
      expect(checkEmailDomain).toHaveBeenCalledOnce();
    });

    it('確認が回数の上限を超えたら、送信できなくする', async () => {
      checkEmailDomain.mockResolvedValue('rate-limited');
      render(ContactForm);
      await commit('user@example.com');

      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('送信できません'));
      expect(button()).toBeDisabled();
      await commit('user@example.org');
      expect(checkEmailDomain).toHaveBeenCalledOnce();
    });

    it('入力が変わった後に届いた結果は使わない', async () => {
      let resolve: (deliverable: boolean) => void;
      checkEmailDomain.mockReturnValueOnce(new Promise((done) => { resolve = done; }));
      render(ContactForm);
      await commit('user@old.example');
      await type('user@new.example');
      resolve!(false);
      await tick();

      expect(screen.getByRole('status')).not.toHaveTextContent(warning);
      expect(email()).not.toHaveClass('input-error');
    });
  });
});
