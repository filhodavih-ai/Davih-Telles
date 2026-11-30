class_name PaintBall
extends MeshInstance3D
## Bola de tinta arremessada. Quando bate numa tela, faz um respingo.

const GRAVITY := Vector3(0, -9.8, 0)

var velocity := Vector3.ZERO
var color := Color.RED
var canvases: Array = []
var rng: RandomNumberGenerator
var life := 6.0
var on_hit: Callable


func setup(p_color: Color, p_vel: Vector3, p_canvases: Array, p_rng: RandomNumberGenerator) -> void:
	color = p_color
	velocity = p_vel
	canvases = p_canvases
	rng = p_rng
	top_level = true
	var s := SphereMesh.new()
	s.radius = 0.035
	s.height = 0.07
	mesh = s
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 0.2
	material_override = m


func _physics_process(delta: float) -> void:
	life -= delta
	if life <= 0.0:
		queue_free()
		return
	var from := global_position
	velocity += GRAVITY * delta
	var to := from + velocity * delta
	for c: PaintCanvas in canvases:
		var a := c.to_local(from)
		var b := c.to_local(to)
		if a.z >= 0.0 and b.z < 0.0:
			var t := a.z / (a.z - b.z)
			var hit := a.lerp(b, t)
			if c.contains_local(hit):
				var power := clampf(velocity.length() / 10.0, 0.25, 1.0)
				c.splat(c.local_to_px(hit), color, power, rng)
				if on_hit.is_valid():
					on_hit.call(power)
				queue_free()
				return
	global_position = to
	if to.y < -0.2:
		queue_free()
