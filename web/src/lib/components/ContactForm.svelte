<script lang="ts">
  import { createBackendClient } from "$lib/client/backendClient";

  const contactClient = createBackendClient();

  let isLoading = $state(false);
  let errors = $state<Record<string, string> | null>(null);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    const form = event.currentTarget as HTMLFormElement;
    const formData = new FormData(form);
    const name = formData.get("name") as string;
    const email = formData.get("email") as string;
    const text = formData.get("text") as string;
    const imRobot = formData.get("im-robot") === "true";

    isLoading = true;
    errors = null;

    try {
      const response = await contactClient.submitContact({ name, email, text, imRobot });

      if (Object.keys(response.errors).length > 0) {
        errors = response.errors;
      } else {
        // 「戻る」で戻ったときに、送信済みの内容が残らないようにする
        form.reset();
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
      {#if errors && Object.keys(errors).length > 0}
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
        <label for="name" class="form-control w-full lg:w-[48%] lg:mr-[2%]">
          <div class="label">
            <span class="label-text text-lg">氏名</span>
          </div>
          <input
            type="text"
            id="name"
            name="name"
            class="input input-bordered w-full"
            required
          />
        </label>
        <label for="email" class="form-control w-full lg:w-[48%] lg:ml-[2%]">
          <div class="label">
            <span class="label-text text-lg">メールアドレス</span>
          </div>
          <input
            type="email"
            id="email"
            name="email"
            class="input input-bordered w-full"
            required
          />
        </label>
      </div>
      <label class="form-control w-full">
        <div class="label">
          <span class="label-text text-lg">本文</span>
        </div>
        <textarea
          name="text"
          class="textarea textarea-bordered w-full"
          rows="5"
          required
        ></textarea>
      </label>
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
          type="submit">送信</button
        >
      {/if}
    </div>
  </form>
