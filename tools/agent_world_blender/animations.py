def build_robot_animations(robot):
    # Deliberately deferred: reliable authored in-place clips require visual review
    # and rig QA. Static Robot V2 keeps clean replacement nodes in v1.
    robot["animation_debt"] = "Idle Walk Work Wait Blocked Failed deferred pending authored rig QA"
    return []
