// plugins/globalToken.ts
import { defineNuxtPlugin } from '#app'
import { useCookie } from '#imports'
import { computed } from 'vue'
import type { VkSession } from '~/utils/vkApi'

const ONE_YEAR = 60 * 60 * 24 * 365

export default defineNuxtPlugin(() => {
    const vkAppId = useRuntimeConfig().public.vkAppId
    const cookieName = `vk_app_${vkAppId}`
    // Long-lived cookie; the token's own expiry is stored inside the value
    const cookie = useCookie<string | null>(cookieName, {
        watch: true,
        path: '/',
        sameSite: 'lax',
        maxAge: ONE_YEAR,
    })

    // The VK openapi SDK this replaced set the same cookie on ".<hostname>".
    // A leftover copy would shadow the one we write, so drop it explicitly.
    function clearLegacyDomainCookie() {
        document.cookie = `${cookieName}=; Max-Age=0; path=/; domain=.${window.location.hostname}`
    }

    // Accepts both our format (access_token=...) and old openapi sessions,
    // whose "sid" field is the access token.
    const token = computed(() => {
        if (!cookie.value) {
            return ''
        }
        const params = new URLSearchParams(String(cookie.value))
        const accessToken = params.get('access_token') || params.get('sid') || ''
        const expire = Number(params.get('expire')) || 0
        if (expire > 0 && expire * 1000 < Date.now()) {
            return ''
        }
        return accessToken
    })

    function setVkSession(session: VkSession) {
        clearLegacyDomainCookie()
        cookie.value = new URLSearchParams({
            access_token: session.accessToken,
            user_id: session.userId,
            expire: String(session.expire),
        }).toString()
    }

    function clearVkSession() {
        clearLegacyDomainCookie()
        cookie.value = null
    }

    return {
        provide: {
            token,
            setVkSession,
            clearVkSession,
        }
    }
})
