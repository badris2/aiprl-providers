const HTTP_METHODS_WITH_BODY = ["POST", "PUT", "PATCH"]

/**
 * Executes an action, and refreshes token if token has expired
 */
export async function executeAction<T>(
  connectorId: string,
  connectorAccessToken: string,
  connectorRefreshToken: string,
  action: (accessToken: string) => Promise<T>,
  onRefreshToken: (
    connectorId: string,
    refreshToken: string
  ) => Promise<string>,
  hasRefreshedToken = false
): Promise<T> {
  if (!connectorId) {
    throw new Error("ConnectorId is required to execute action.")
  }

  if (!connectorAccessToken) {
    throw new Error("ConnectorAccessToken is required to execute action.")
  }

  if (!action) {
    throw new Error("Action is required to execute action.")
  }

  if (!onRefreshToken) {
    throw new Error("onRefreshToken is required to execute action.")
  }

  try {
    return await action(connectorAccessToken)
  } catch (e) {
    if (hasRefreshedToken) {
      console.log(e)
      throw new Error(
        `Failed to run action for connector after refreshing token. ConnectorId=${connectorId}`
      )
    }

    const newAccessToken = await onRefreshToken(
      connectorId,
      connectorRefreshToken
    )

    return await executeAction(
      connectorId,
      newAccessToken,
      connectorRefreshToken,
      action,
      onRefreshToken,
      true
    )
  }
}

export function isBodiedRequest(req: Request) {
  return HTTP_METHODS_WITH_BODY.includes(req.method)
}

