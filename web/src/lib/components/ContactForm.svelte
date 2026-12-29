<script lang="ts">
  import { onDestroy } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { createBackendClient } from "$lib/client/backendClient";
  import { debounce } from "$lib/debounce";
  import { suggestEmail } from "$lib/email-typo";

  const contactClient = createBackendClient();

  let isLoading = $state(false);
  let errors = $state<Record<string, string> | null>(null);
  // APIが429を返したら、このページからは送信できなくする
  let rateLimited = $state(false);

  let name = $state("");
  let email = $state("");
  let text = $state("");

  // 開いた直後からエラーにしないように、入力するか欄を離れた項目だけを空欄のエラーにする
  const untouched = { name: false, email: false, text: false };
  let touched = $state({ ...untouched });
  const missing = $derived({
    name: touched.name && name.trim() === "",
    email: touched.email && email.trim() === "",
    text: touched.text && text.trim() === ""
  });

  // 入力中のメールアドレスのドメインが受信できるかを、入力が800ms止まるたびに確認する。送るのはドメインだけ。
  // 結果はドメインごとに持つので、入力が変わった後に届いた結果は、今の入力に使われない
  let results = $state<Record<string, boolean | null>>({});
  const pendingDomains = new SvelteSet<string>();
  const domain = $derived(emailDomain(email));
  const deliverable = $derived(domain ? results[domain] : undefined);
  const checking = $derived(pendingDomains.has(domain));
  // 必須の項目がそろい、ドメインが受信できると確認できたときだけ送信できる
  const canSubmit = $derived(!rateLimited && name.trim() !== "" && text.trim() !== "" && deliverable === true);

  // 形式のエラーと打ち間違いの候補は、入力が止まったアドレスに対してだけ出し、入力を再開したら消す
  let settledEmail = $state("");
  const settled = $derived(settledEmail === email);
  const suggestion = $derived(settled ? suggestEmail(email) : "");
  const invalidFormat = $derived(settled && email.trim() !== "" && !domain);
  const unverified = $derived(deliverable === null && !checking);
  const emailError = $derived(missing.email || invalidFormat || deliverable === false || unverified);

  function applySuggestion() {
    email = suggestion;
    scheduleCheck.cancel();
    void checkDomain();
  }

  function emailDomain(value: string): string {
    const match = /^[^\s@]+@((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,})$/i.exec(value.trim());
    return match?.[1]?.toLowerCase() ?? "";
  }

  async function checkDomain() {
    settledEmail = email;
    const target = domain;
    // 判定できなかった(null)ドメインは、もう一度確認できる
    if (!target || rateLimited || pendingDomains.has(target) || typeof results[target] === "boolean") return;
    pendingDomains.add(target);
    const result = await contactClient.checkEmailDomain(target);
    pendingDomains.delete(target);
    if (result === "rate-limited") rateLimited = true;
    else results[target] = result;
  }

  const scheduleCheck = debounce(checkDomain, 800);
  onDestroy(() => scheduleCheck.cancel());

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!canSubmit || isLoading) return;

    const form = event.currentTarget as HTMLFormElement;
    const imRobot = new FormData(form).get("im-robot") === "true";

    isLoading = true;
    errors = null;

    try {
      const response = await contactClient.submitContact({ name, email, text, imRobot });

      if (response === "rate-limited") {
        rateLimited = true;
      } else if (Object.keys(response.errors).length > 0) {
        errors = response.errors;
      } else {
        // 「戻る」で戻ったときに、送信済みの内容が残らないようにする
        form.reset();
        touched = { ...untouched };
        window.location.assign("/contact/complete");
      }
    } catch {
      errors = { general: "送信に失敗しました。しばらくしてから再度お試しください。" };
    } finally {
      isLoading = false;
    }
  }
</script>

  <form id="form" onsubmit={handleSubmit}>
    <div
      class="flex flex-col gap-y-7 lg:flex-row lg:flex-wrap justify-center lg:w-[80%] mx-auto"
    >
      {#if rateLimited}
        <div role="alert" class="alert alert-error">
          <span>操作の回数が上限に達したため、送信できません。しばらくしてから、ページを再読み込みしてください。</span>
        </div>
      {:else if errors && Object.keys(errors).length > 0}
        <div role="alert" class="alert alert-error">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            class="h-6 w-6 shrink-0 stroke-current"
            fill="none"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <ul>
            {#each Object.values(errors) as error}
              <li>{error}</li>
            {/each}
          </ul>
        </div>
      {/if}
      <div class="flex w-full flex-col lg:flex-row gap-y-2 lg:gap-y-0">
        <div class="w-full lg:w-[48%] lg:mr-[2%]">
        <label for="name" class="form-control w-full">
          <div class="label">
            <span class="label-text text-lg">氏名（必須）</span>
          </div>
          <input
            type="text"
            id="name"
            name="name"
            class="input input-bordered w-full"
            bind:value={name}
            class:input-error={missing.name}
            aria-invalid={missing.name}
            aria-describedby={missing.name ? "name-error" : undefined}
            oninput={() => (touched.name = true)}
            onblur={() => (touched.name = true)}
            required
          />
        </label>
        {#if missing.name}
          <p id="name-error" class="text-sm text-error mt-1">氏名を入力してください。</p>
        {/if}
        </div>
        <!-- 警告は入力欄の名前に含めないように、labelの外に置く -->
        <div class="w-full lg:w-[48%] lg:ml-[2%]">
        <label for="email" class="form-control w-full">
          <div class="label">
            <span class="label-text text-lg">メールアドレス（必須）</span>
          </div>
          <div class="relative">
            <input
              type="email"
              id="email"
              name="email"
              class="input input-bordered w-full pr-10"
              class:input-success={deliverable === true}
              required
              bind:value={email}
              class:input-error={emailError}
              aria-invalid={emailError}
              oninput={() => {
                touched.email = true;
                scheduleCheck();
              }}
              onblur={() => (touched.email = true)}
              aria-describedby={missing.email ? "email-error" : "email-message"}
            />
            {#if checking}
              <!-- 読み上げは下のstatusで行う。labelの中なので、入力欄の名前に含めないようにする -->
              <span
                data-testid="email-checking"
                aria-hidden="true"
                class="loading loading-spinner loading-sm absolute right-3 top-1/2 -translate-y-1/2"
              ></span>
            {/if}
          </div>
        </label>
        {#if missing.email}
          <p id="email-error" class="text-sm text-error mt-1">メールアドレスを入力してください。</p>
        {/if}
        <p id="email-message" role="status" class="text-sm mt-1">
          {#if suggestion}
            <span class="block">
              もしかして {suggestion} ですか？
              <button type="button" class="btn btn-xs ml-2" onclick={applySuggestion}>修正する</button>
            </span>
          {/if}
          {#if checking}
            <span class="sr-only">ドメインを確認しています…</span>
          {:else if deliverable === true}
            <span class="sr-only">ドメインを確認できました。</span>
          {:else if invalidFormat}
            <span class="text-error">メールアドレスの形式が正しくありません。</span>
          {:else if deliverable === false}
            <span class="text-error">このドメインはメールを受け取れないようです。入力内容を確認してください。</span>
          {:else if unverified}
            <span class="text-error">ドメインを確認できませんでした。</span>
            <button type="button" class="btn btn-xs ml-2" onclick={checkDomain}>再確認する</button>
          {/if}
        </p>
        </div>
      </div>
      <div class="w-full">
      <label class="form-control w-full">
        <div class="label">
          <span class="label-text text-lg">本文（必須）</span>
        </div>
        <textarea
          name="text"
          class="textarea textarea-bordered w-full"
          bind:value={text}
          class:textarea-error={missing.text}
          aria-invalid={missing.text}
          aria-describedby={missing.text ? "text-error" : undefined}
          oninput={() => (touched.text = true)}
          onblur={() => (touched.text = true)}
          rows="5"
          required
        ></textarea>
      </label>
      {#if missing.text}
        <p id="text-error" class="text-sm text-error mt-1">本文を入力してください。</p>
      {/if}
      </div>
      <div class="form-control hidden" aria-hidden="true">
        <label for="im-robot" class="label cursor-pointer">
          <span class="label-text">私はロボットです</span>
          <input
            name="im-robot"
            id="im-robot"
            type="checkbox"
            class="checkbox"
            value="true"
          />
        </label>
      </div>
      {#if isLoading}
        <button
          class="btn btn-neutral w-full lg:w-[50%] block mx-auto mt-5"
          type="submit"
          disabled
        >
          <div class="flex justify-center items-center gap-x-2">
            <span class="loading loading-spinner"></span>
            送信中…
          </div>
        </button>
      {:else}
        <button
          class="btn btn-neutral w-full lg:w-[80%] block mx-auto"
          type="submit"
          disabled={!canSubmit}>送信</button
        >
      {/if}
    </div>
  </form>
