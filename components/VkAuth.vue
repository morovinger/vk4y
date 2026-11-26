<script setup>

import { useGlobalError } from '~/composables/useGlobalError';
import { useI18n } from 'vue-i18n';
import { consumeVkLoginRedirect, redirectToVkLogin } from '~/utils/vkApi';

const { t } = useI18n()
const { setError } = useGlobalError()
const { public: { vkAppId } } = useRuntimeConfig()
const { $token, $setVkSession, $clearVkSession } = useNuxtApp()
const reachGoal = useMetrikaGoal()

const login = () => {
  redirectToVkLogin(vkAppId);
};

const logout = () => {
  $clearVkSession();
};

onMounted(() => {
  // VK returns here from the login page with the token in the URL hash
  const result = consumeVkLoginRedirect();
  if (!result) {
    return;
  }
  if ('session' in result) {
    $setVkSession(result.session);
    reachGoal('vk_login');
  } else {
    console.log('User failed to login or denied access', result.error);
    setError(t('error_login'));
  }
});
</script>

<template>
  <div class="flex auth">
    <div
      v-if="$token"
      class="logout"
    >
      <p>{{ $t('logged') }}</p>
      <v-btn
        color="primary"
        @click="logout"
      >
        {{ $t('logout') }}
      </v-btn>
    </div>
    <div
      v-else
      class="login"
    >
      <v-btn @click="login">
        {{ $t('login') }}
      </v-btn>
    </div>
  </div>
</template>

<style lang="less">
.auth {
  justify-content: end;
  margin-top: 50px;
}
</style>