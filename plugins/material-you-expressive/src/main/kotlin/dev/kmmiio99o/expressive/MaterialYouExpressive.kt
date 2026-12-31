@file:JvmName("MaterialYouExpressive")

package dev.kmmiio99o.expressive

import app.valenced.bridge.asDelegate
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeAsyncMethod
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Suppress("UNUSED")
val materialYouExpressive = plugin {
    var avatars: AvatarShapes? = null

    start {
        avatars = AvatarShapes(dexFinder, initiallyEnabled = true)

        val method = if (manifest.id == "dev.kmmiio99o.material-you-expressive") {
            "dev.kmmiio99o.expressive.setAvatarShapes"
        } else {
            "${manifest.id}.setAvatarShapes"
        }
        registerNativeAsyncMethod(method) { args ->
            val enabled by args.asDelegate().boolean()
            withContext(Dispatchers.Main) { avatars?.setEnabled(enabled) }
            null
        }
    }

    stop {
        avatars?.dispose()
        avatars = null
    }
}
