// utils/vkApi.ts
//
// Minimal VK auth + API transport that works without third-party cookies.
//
// The VK Open API SDK (openapi.js) learns about the session through a
// credentialed cross-site request to login.vk.ru, which Firefox (Total Cookie
// Protection) and Safari (ITP) answer with "not logged in". Instead we use the
// OAuth implicit flow: VK redirects back to this site with the access token in
// the URL hash, and API calls go to api.vk.ru as JSONP with that token.

export const VK_API_VERSION = '5.199'

// friends (2) | photos (4), the same scope the openapi login used to request
const VK_SCOPE = 2 | 4

const STATE_KEY = 'vk4y_oauth_state'
// Written by the inline head script in nuxt.config.ts
const RESULT_KEY = 'vk4y_oauth_result'

export interface VkApiError {
    error_code: number
    error_msg: string
    request_params?: Array<{ key: string; value: string }>
}

export interface VkApiResult<T> {
    response?: T
    error?: VkApiError
}

export interface VkSession {
    accessToken: string
    userId: string
    /** Unix seconds; 0 = does not expire */
    expire: number
}

/** Navigate to the VK login page; VK returns to the current page with a token. */
export function redirectToVkLogin(appId: string | number) {
    const state = Math.random().toString(36).slice(2)
    sessionStorage.setItem(STATE_KEY, state)

    const params = new URLSearchParams({
        client_id: String(appId),
        display: 'page',
        redirect_uri: window.location.origin + window.location.pathname,
        scope: String(VK_SCOPE),
        response_type: 'token',
        state,
        v: VK_API_VERSION,
    })
    window.location.assign(`https://oauth.vk.ru/authorize?${params}`)
}

/**
 * Read the OAuth result VK put in the URL hash, if any. An inline script in
 * nuxt.config.ts (app.head) has already moved the hash to sessionStorage and
 * cleaned the address bar. Returns null when the page was not opened by a VK
 * redirect.
 */
export function consumeVkLoginRedirect(): { session: VkSession } | { error: string } | null {
    const hash = sessionStorage.getItem(RESULT_KEY)
    if (!hash) {
        return null
    }
    sessionStorage.removeItem(RESULT_KEY)

    const params = new URLSearchParams(hash)
    const expectedState = sessionStorage.getItem(STATE_KEY)
    sessionStorage.removeItem(STATE_KEY)

    // The state check rejects tokens planted through a crafted link
    if (!expectedState || params.get('state') !== expectedState) {
        return { error: 'state mismatch' }
    }

    const accessToken = params.get('access_token')
    if (!accessToken) {
        return { error: params.get('error_description') || params.get('error') || 'no token' }
    }

    const expiresIn = Number(params.get('expires_in')) || 0
    return {
        session: {
            accessToken,
            userId: params.get('user_id') || '',
            expire: expiresIn > 0 ? Math.floor(Date.now() / 1000) + expiresIn : 0,
        },
    }
}

let callbackSeq = 0

/** Call a VK API method as JSONP (api.vk.ru does not send CORS headers for us). */
export function vkApiCall<T>(
    method: string,
    params: Record<string, string | number>,
    accessToken: string,
): Promise<VkApiResult<T>> {
    return new Promise((resolve) => {
        const callbackName = `__vk4yApi${Date.now()}_${callbackSeq++}`
        const query = new URLSearchParams()
        for (const [key, value] of Object.entries(params)) {
            query.set(key, String(value))
        }
        if (!query.has('v')) {
            query.set('v', VK_API_VERSION)
        }
        query.set('access_token', accessToken)
        query.set('callback', callbackName)

        const script = document.createElement('script')
        const jsonpWindow = window as unknown as Record<string, unknown>

        const finish = (result: VkApiResult<T>) => {
            clearTimeout(timer)
            Reflect.deleteProperty(jsonpWindow, callbackName)
            script.remove()
            resolve(result)
        }
        const timer = setTimeout(() => {
            finish({ error: { error_code: -1, error_msg: `VK API timeout: ${method}` } })
        }, 30000)

        jsonpWindow[callbackName] = (data: VkApiResult<T>) => finish(data)
        script.onerror = () => {
            finish({ error: { error_code: -1, error_msg: `VK API network error: ${method}` } })
        }
        script.src = `https://api.vk.ru/method/${method}?${query}`
        document.head.appendChild(script)
    })
}
