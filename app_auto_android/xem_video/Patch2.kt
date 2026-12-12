    suspend fun executeGetElementText(
        config: Map<String, Any>,
        service: AccessibilityService
    ): String = withContext(Dispatchers.Default) {
        val locator = config["locator"]
            ?: throw ActionException("GET_ELEMENT_TEXT Error: Missing locator in config")
        val timeoutMs = (config["timeoutMs"] as? Number)?.toLong() ?: 5000L
        val scanIntervalMs = (config["scanIntervalMs"] as? Number)?.toLong() ?: 500L
        
        val returnAllStr = config["returnAll"]?.toString() ?: config["isMultiple"]?.toString() ?: config["multiple"]?.toString() ?: "false"
        val returnAll = returnAllStr.equals("true", ignoreCase = true)

        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            val root = service.rootInActiveWindow
            if (root != null) {
                if (returnAll) {
                    val nodes = findAllNodesByLocator(root, locator)
                    if (nodes.isNotEmpty()) {
                        val texts = nodes.map { node ->
                            node.text?.toString()?.trim()
                                ?: node.contentDescription?.toString()?.trim()
                                ?: ""
                        }
                        return@withContext org.json.JSONArray(texts).toString()
                    }
                } else {
                    val node = findNodeByLocator(root, locator)
                    if (node != null) {
                        val txt = node.text?.toString()?.trim()
                            ?: node.contentDescription?.toString()?.trim()
                            ?: ""
                        return@withContext txt
                    }
                }
            }
            delay(scanIntervalMs)
        }
        throw ActionException("GET_ELEMENT_TEXT Error: Element timeout after $timeoutMs ms for locator: $locator")
    }
