extends Node3D
## Pintura VR — estúdio de pintura ao ar livre para Meta Quest (OpenXR).
##
## Controles no Quest:
##   Mão esquerda segura a PALETA, mão direita segura o PINCEL.
##   Encoste a ponta do pincel numa cor da paleta para pegar a tinta.
##   Encoste o pincel numa tela para pintar (mais fundo = traço mais grosso).
##   Gatilho direito no ar = pinta fitas 3D flutuando.
##   Grip direito = pega uma bola de tinta; solte balançando a mão para arremessar.
##   Analógico direito (cima/baixo) = tamanho do pincel.
##   A = desfazer   B = salvar as pinturas em PNG
##   X = limpar tudo   Analógico esquerdo (lados) = girar
##
## Sem headset (PC): mouse esquerdo pinta, direito arremessa tinta,
##   1-9/0 cores, R arco-íris, Z desfazer, C limpar, S salvar, roda = tamanho,
##   setas = olhar em volta.

const COLORS := [
	Color("e63946"), Color("f77f00"), Color("fcbf49"), Color("90be6d"),
	Color("2a9d8f"), Color("4cc9f0"), Color("3a56d4"), Color("9b5de5"),
	Color("f15bb5"), Color("7f5539"), Color("1b1b1b"), Color("ffffff"),
]

var xr_mode := false
var demo := false
var shot := 1
var out_path := ""

var rng := RandomNumberGenerator.new()
var canvases: Array = []
var easel_canvas: PaintCanvas
var mural: PaintCanvas
var small_canvas: PaintCanvas

var xr_origin: XROrigin3D
var xr_cam: XRCamera3D
var left: XRController3D
var right: XRController3D
var desk_cam: Camera3D

var brush_root: Node3D
var brush_tip: Node3D
var tip_ball: MeshInstance3D
var tip_mat: StandardMaterial3D
var held_ball: MeshInstance3D
var palette: Node3D
var blobs: Array = []  # [{node, color, rainbow}]
var hud: Label3D
var help_label: Label

var color: Color = COLORS[0]
var rainbow := false
var hue := 0.0
var brush_radius_m := 0.012
var undo_stack: Array = []

var painting_canvas: PaintCanvas = null
var last_px := Vector2.ZERO
var air_stroke: AirStroke = null
var prev_right_pos := Vector3.ZERO
var right_vel := Vector3.ZERO
var haptic_timer := 0.0
var mouse_painting := false
var snap_ready := true


func _ready() -> void:
	rng.seed = 7
	for a in OS.get_cmdline_user_args():
		if a == "--demo":
			demo = true
		elif a.begins_with("--shot="):
			shot = int(a.substr(7))
		elif a.begins_with("--out="):
			out_path = a.substr(6)

	_build_world()
	_build_player()

	var xri := XRServer.find_interface("OpenXR")
	if not demo and xri and xri.is_initialized():
		xr_mode = true
		get_viewport().use_xr = true
		DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
		xr_cam.current = true
		_connect_xr_buttons()
	else:
		desk_cam.current = true
		if not demo:
			left.visible = false
			right.visible = false
			_build_help()
	_set_color(COLORS[0], false)
	if demo:
		_run_demo()


# ---------------------------------------------------------------- mundo

func _mat(c: Color, rough := 0.8) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rough
	return m


func _box(size: Vector3, pos: Vector3, c: Color, parent: Node = self) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var b := BoxMesh.new()
	b.size = size
	mi.mesh = b
	mi.material_override = _mat(c)
	mi.position = pos
	parent.add_child(mi)
	return mi


func _cyl(r_top: float, r_bot: float, h: float, pos: Vector3, c: Color, parent: Node = self) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = r_top
	cm.bottom_radius = r_bot
	cm.height = h
	mi.mesh = cm
	mi.material_override = _mat(c)
	mi.position = pos
	parent.add_child(mi)
	return mi


func _sphere(r: float, pos: Vector3, c: Color, parent: Node = self, h_scale := 1.0) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var s := SphereMesh.new()
	s.radius = r
	s.height = r * 2.0 * h_scale
	s.radial_segments = 24
	s.rings = 12
	mi.mesh = s
	mi.material_override = _mat(c, 0.35)
	mi.position = pos
	parent.add_child(mi)
	return mi


func _build_world() -> void:
	var env := Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color(0.25, 0.5, 0.9)
	sm.sky_horizon_color = Color(0.85, 0.88, 0.95)
	sm.ground_horizon_color = Color(0.6, 0.7, 0.55)
	sm.ground_bottom_color = Color(0.3, 0.45, 0.25)
	sky.sky_material = sm
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.45
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 0.85
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-50, 35, 0)
	sun.light_energy = 0.95
	sun.shadow_enabled = true
	add_child(sun)

	# grama e colinas
	var g := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(300, 300)
	g.mesh = pm
	g.material_override = _mat(Color(0.42, 0.66, 0.3))
	g.position.y = -0.12
	add_child(g)
	for h in [[Vector3(-30, -8, -60), 30.0, Color(0.36, 0.6, 0.3)],
			[Vector3(25, -10, -70), 34.0, Color(0.32, 0.55, 0.28)],
			[Vector3(-5, -14, -95), 40.0, Color(0.45, 0.62, 0.42)],
			[Vector3(60, -10, -20), 30.0, Color(0.38, 0.6, 0.3)],
			[Vector3(-60, -10, 10), 32.0, Color(0.38, 0.6, 0.32)]]:
		var hill := _sphere(h[1], h[0], h[2])
		hill.scale = Vector3(1, 0.45, 1)

	# deck de madeira
	var deck := _cyl(3.2, 3.2, 0.12, Vector3(0, -0.06, -0.8), Color(0.62, 0.43, 0.27))
	deck.material_override.roughness = 0.9
	for i in 9:
		_box(Vector3(6.3, 0.005, 0.02), Vector3(0, 0.002, -3.6 + i * 0.7), Color(0.5, 0.33, 0.2))

	# muro do mural
	_box(Vector3(5.0, 3.0, 0.25), Vector3(0, 1.5, -3.35), Color(0.93, 0.91, 0.86))
	_box(Vector3(5.2, 0.12, 0.35), Vector3(0, 3.02, -3.35), Color(0.75, 0.42, 0.3))
	mural = PaintCanvas.new()
	add_child(mural)
	mural.setup(Vector2(4.4, 2.4), Vector2i(1408, 768), Color(0.98, 0.97, 0.94))
	mural.position = Vector3(0, 1.5, -3.215)
	canvases.append(mural)

	# cavalete principal
	var easel := Node3D.new()
	easel.position = Vector3(0, 0, -0.85)
	add_child(easel)
	var wood := Color(0.55, 0.36, 0.2)
	var leg1 := _box(Vector3(0.04, 1.9, 0.04), Vector3(-0.38, 0.95, 0.0), wood, easel)
	leg1.rotation_degrees = Vector3(-8, 0, -6)
	var leg2 := _box(Vector3(0.04, 1.9, 0.04), Vector3(0.38, 0.95, 0.0), wood, easel)
	leg2.rotation_degrees = Vector3(-8, 0, 6)
	var leg3 := _box(Vector3(0.04, 1.8, 0.04), Vector3(0, 0.85, -0.35), wood, easel)
	leg3.rotation_degrees = Vector3(18, 0, 0)
	_box(Vector3(1.05, 0.05, 0.08), Vector3(0, 0.86, 0.08), wood, easel)
	_box(Vector3(1.04, 0.79, 0.03), Vector3(0, 1.28, 0.02), Color(0.4, 0.27, 0.15), easel).rotation_degrees.x = -8
	easel_canvas = PaintCanvas.new()
	easel.add_child(easel_canvas)
	easel_canvas.setup(Vector2(1.0, 0.75), Vector2i(1024, 768), Color(0.98, 0.97, 0.93))
	easel_canvas.position = Vector3(0, 1.28, 0.04)
	easel_canvas.rotation_degrees.x = -8
	canvases.append(easel_canvas)

	# cavalete pequeno à esquerda
	var easel2 := Node3D.new()
	easel2.position = Vector3(-1.35, 0, -0.35)
	easel2.rotation_degrees.y = 50
	add_child(easel2)
	for x in [-0.22, 0.22]:
		var l := _box(Vector3(0.03, 1.5, 0.03), Vector3(x, 0.75, 0), wood, easel2)
		l.rotation_degrees = Vector3(-8, 0, -6 if x < 0 else 6)
	_box(Vector3(0.62, 0.04, 0.07), Vector3(0, 0.84, 0.07), wood, easel2)
	small_canvas = PaintCanvas.new()
	easel2.add_child(small_canvas)
	small_canvas.setup(Vector2(0.55, 0.55), Vector2i(512, 512), Color(0.98, 0.97, 0.93))
	small_canvas.position = Vector3(0, 1.15, 0.04)
	small_canvas.rotation_degrees.x = -8
	canvases.append(small_canvas)

	# mesinha com potes de tinta
	var table := Node3D.new()
	table.position = Vector3(1.1, 0, -0.45)
	add_child(table)
	_cyl(0.32, 0.32, 0.04, Vector3(0, 0.72, 0), Color(0.85, 0.82, 0.75), table)
	_cyl(0.03, 0.04, 0.72, Vector3(0, 0.36, 0), Color(0.3, 0.3, 0.32), table)
	for i in 6:
		var a := i * TAU / 6.0
		var p := Vector3(cos(a) * 0.19, 0.8, sin(a) * 0.19)
		_cyl(0.045, 0.045, 0.12, p, Color(0.9, 0.9, 0.92), table)
		var top := _cyl(0.043, 0.043, 0.01, p + Vector3(0, 0.058, 0), COLORS[i * 2], table)
		top.material_override.roughness = 0.2
	var cup := _cyl(0.05, 0.04, 0.14, Vector3(0, 0.81, 0), Color(0.3, 0.55, 0.8), table)
	cup.material_override.roughness = 0.3
	for i in 3:
		var stick := _cyl(0.005, 0.005, 0.3, Vector3(-0.015 + i * 0.015, 0.92, 0), Color(0.9, 0.75, 0.45), table)
		stick.rotation_degrees.z = -10 + i * 10

	# vasos de planta
	for p in [Vector3(-2.3, 0, -2.4), Vector3(2.3, 0, -2.4), Vector3(2.4, 0, 0.6)]:
		_cyl(0.2, 0.15, 0.4, p + Vector3(0, 0.2, 0), Color(0.75, 0.4, 0.28))
		for j in 5:
			var leaf := _sphere(0.18, p + Vector3(rng.randf_range(-0.1, 0.1), 0.55 + j * 0.08, rng.randf_range(-0.1, 0.1)), Color(0.25, 0.55 + j * 0.03, 0.25))
			leaf.scale = Vector3(1, 1.3, 1)


# ---------------------------------------------------------------- jogador

func _build_player() -> void:
	xr_origin = XROrigin3D.new()
	add_child(xr_origin)
	xr_cam = XRCamera3D.new()
	xr_cam.position = Vector3(0, 1.6, 0)
	xr_origin.add_child(xr_cam)

	left = XRController3D.new()
	left.tracker = "left_hand"
	xr_origin.add_child(left)
	right = XRController3D.new()
	right.tracker = "right_hand"
	xr_origin.add_child(right)

	_build_controller_shell(left)
	_build_controller_shell(right)

	# pincel na mão direita
	brush_root = Node3D.new()
	brush_root.rotation_degrees.x = -25
	right.add_child(brush_root)
	var handle := _cyl(0.007, 0.011, 0.2, Vector3(0, 0, -0.06), Color(0.85, 0.2, 0.25), brush_root)
	handle.rotation_degrees.x = -90
	handle.material_override.roughness = 0.25
	var ferrule := _cyl(0.008, 0.007, 0.04, Vector3(0, 0, -0.18), Color(0.8, 0.8, 0.85), brush_root)
	ferrule.rotation_degrees.x = -90
	ferrule.material_override.metallic = 0.9
	ferrule.material_override.roughness = 0.25
	var bristles := _cyl(0.002, 0.008, 0.04, Vector3(0, 0, -0.22), Color(0.9, 0.82, 0.65), brush_root)
	bristles.rotation_degrees.x = -90
	brush_tip = Node3D.new()
	brush_tip.position = Vector3(0, 0, -0.245)
	brush_root.add_child(brush_tip)
	tip_ball = _sphere(1.0, Vector3.ZERO, Color.WHITE, brush_tip)
	tip_mat = tip_ball.material_override
	tip_mat.roughness = 0.15
	_update_tip_size()

	held_ball = _sphere(0.035, Vector3(0, 0.05, -0.05), Color.WHITE, right)
	held_ball.visible = false

	# paleta na mão esquerda
	palette = Node3D.new()
	palette.position = Vector3(0.06, 0.02, -0.06)
	palette.rotation_degrees = Vector3(-55, 0, -10)
	left.add_child(palette)
	var board := _cyl(0.14, 0.14, 0.012, Vector3.ZERO, Color(0.78, 0.6, 0.38), palette)
	board.scale = Vector3(1.15, 1, 0.9)
	var hole := _cyl(0.022, 0.022, 0.014, Vector3(-0.1, 0, 0.05), Color(0.2, 0.15, 0.1), palette)
	hole.scale = Vector3(1, 1, 1)
	var n := COLORS.size()
	for i in n:
		var a := PI * 0.9 - i * (PI * 1.65 / (n - 1))
		var p := Vector3(cos(a) * 0.115, 0.009, -sin(a) * 0.09)
		var blob := _sphere(0.017, p, COLORS[i], palette, 0.45)
		blob.material_override.roughness = 0.15
		blobs.append({"node": blob, "color": COLORS[i], "rainbow": false})
	# bolinha arco-íris no centro
	var rb := Node3D.new()
	rb.position = Vector3(0.01, 0.01, 0.0)
	palette.add_child(rb)
	for i in 6:
		var a := i * TAU / 6.0
		_sphere(0.009, Vector3(cos(a) * 0.012, 0, sin(a) * 0.012), Color.from_hsv(i / 6.0, 0.85, 1.0), rb, 0.6)
	blobs.append({"node": rb, "color": Color.WHITE, "rainbow": true})

	hud = Label3D.new()
	hud.font_size = 28
	hud.pixel_size = 0.0004
	hud.outline_size = 6
	hud.position = Vector3(0, 0.04, 0.06)
	hud.rotation_degrees.x = -60
	hud.text = ""
	left.add_child(hud)

	desk_cam = Camera3D.new()
	desk_cam.fov = 70
	add_child(desk_cam)
	desk_cam.look_at_from_position(Vector3(0, 1.62, 0.25), Vector3(0, 1.22, -0.85))


func _build_controller_shell(c: XRController3D) -> void:
	var body := _cyl(0.018, 0.022, 0.11, Vector3(0, -0.02, 0.035), Color(0.92, 0.92, 0.94), c)
	body.rotation_degrees.x = -70
	var ring := MeshInstance3D.new()
	var t := TorusMesh.new()
	t.inner_radius = 0.035
	t.outer_radius = 0.045
	ring.mesh = t
	ring.material_override = _mat(Color(0.93, 0.93, 0.95), 0.4)
	ring.position = Vector3(0, 0.025, -0.02)
	ring.rotation_degrees.x = -30
	c.add_child(ring)


# ---------------------------------------------------------------- estado do pincel

func _current_color() -> Color:
	return Color.from_hsv(fmod(hue, 1.0), 0.85, 1.0) if rainbow else color


func _set_color(c: Color, rb: bool) -> void:
	color = c
	rainbow = rb
	_refresh_tip()


func _refresh_tip() -> void:
	tip_mat.albedo_color = _current_color()
	held_ball.material_override.albedo_color = _current_color()
	hud.text = "Pincel %d mm %s" % [int(brush_radius_m * 2000), "| ARCO-ÍRIS" if rainbow else ""]


func _update_tip_size() -> void:
	tip_ball.scale = Vector3.ONE * brush_radius_m
	if hud:
		_refresh_tip()


func _push_undo(entry: Dictionary) -> void:
	undo_stack.append(entry)
	if undo_stack.size() > 25:
		undo_stack.pop_front()


func _undo() -> void:
	if undo_stack.is_empty():
		return
	var e: Dictionary = undo_stack.pop_back()
	match e.type:
		"canvas":
			(e.canvas as PaintCanvas).restore(e.image)
		"air":
			if is_instance_valid(e.node):
				e.node.queue_free()
		"all":
			for pair in e.images:
				(pair[0] as PaintCanvas).restore(pair[1])


func _clear_all() -> void:
	var imgs := []
	for c: PaintCanvas in canvases:
		imgs.append([c, c.snapshot()])
		c.clear()
	_push_undo({"type": "all", "images": imgs})
	for ch in get_children():
		if ch is AirStroke:
			ch.queue_free()


func _save_all() -> void:
	var stamp := Time.get_datetime_string_from_system().replace(":", "-")
	var names := ["mural", "cavalete", "tela_pequena"]
	for i in canvases.size():
		canvases[i].image.save_png("user://%s_%s.png" % [names[i], stamp])
	print("Pinturas salvas em ", ProjectSettings.globalize_path("user://"))


func _throw_ball(from: Vector3, vel: Vector3) -> void:
	var b := PaintBall.new()
	add_child(b)
	b.setup(_current_color(), vel, canvases, rng)
	b.global_position = from
	b.on_hit = _on_ball_hit


func _on_ball_hit(power: float) -> void:
	_haptic(0.6 * power, 0.08)


# ---------------------------------------------------------------- VR

func _haptic(amp: float, dur: float) -> void:
	if xr_mode:
		right.trigger_haptic_pulse("haptic", 0.0, amp, dur, 0.0)


func _physics_process(delta: float) -> void:
	if not xr_mode:
		return
	var rp := right.global_position
	right_vel = right_vel.lerp((rp - prev_right_pos) / maxf(delta, 0.001), 0.5)
	prev_right_pos = rp
	if rainbow:
		hue += delta * 0.3
		_refresh_tip()
	haptic_timer -= delta

	var tip := brush_tip.global_position

	# pegar tinta na paleta
	for b in blobs:
		if tip.distance_to(b.node.global_position) < 0.028:
			if b.rainbow != rainbow or (not b.rainbow and b.color != color):
				_set_color(b.color, b.rainbow)
				_haptic(0.5, 0.05)

	# encostar numa tela
	var touching: PaintCanvas = null
	var lp := Vector3.ZERO
	for c: PaintCanvas in canvases:
		var p := c.to_local(tip)
		if p.z < 0.008 and p.z > -0.07 and c.contains_local(p):
			touching = c
			lp = p
			break
	if touching:
		var pressure := clampf((0.008 - lp.z) / 0.03, 0.3, 1.0)
		var r := int(brush_radius_m * touching.px_per_m() * (0.4 + 0.6 * pressure))
		var px := touching.local_to_px(lp)
		if painting_canvas != touching:
			_push_undo({"type": "canvas", "canvas": touching, "image": touching.snapshot()})
			painting_canvas = touching
			touching.stamp(px, _current_color(), r)
		else:
			touching.line(last_px, px, _current_color(), r)
		last_px = px
		if haptic_timer <= 0.0:
			_haptic(0.15 + 0.25 * pressure, 0.03)
			haptic_timer = 0.05
	else:
		painting_canvas = null

	# fitas 3D no ar com o gatilho
	var trig := right.get_float("trigger")
	if trig > 0.1 and not touching:
		if air_stroke == null:
			air_stroke = AirStroke.new()
			add_child(air_stroke)
			_push_undo({"type": "air", "node": air_stroke})
		var side := brush_tip.global_transform.basis.x.normalized() * brush_radius_m * (0.6 + 1.4 * trig)
		air_stroke.add_point(tip, side, _current_color())
		if air_stroke.pts.size() > 400:
			air_stroke = null
	else:
		air_stroke = null

	# tamanho do pincel
	var stick := right.get_vector2("primary")
	if absf(stick.y) > 0.3:
		brush_radius_m = clampf(brush_radius_m * (1.0 + stick.y * delta * 1.5), 0.003, 0.05)
		_update_tip_size()

	# girar com analógico esquerdo
	var ls := left.get_vector2("primary")
	if absf(ls.x) > 0.7 and snap_ready:
		snap_ready = false
		var pivot := xr_cam.global_position
		xr_origin.global_transform = Transform3D().translated(-pivot).rotated(Vector3.UP, -signf(ls.x) * deg_to_rad(30)).translated(pivot) * xr_origin.global_transform
	elif absf(ls.x) < 0.3:
		snap_ready = true


func _connect_xr_buttons() -> void:
	right.button_pressed.connect(_on_right_pressed)
	right.button_released.connect(_on_right_released)
	left.button_pressed.connect(_on_left_pressed)


func _on_right_pressed(n: String) -> void:
	if n == "ax_button":
		_undo()
		_haptic(0.3, 0.05)
	elif n == "by_button":
		_save_all()
		_haptic(0.6, 0.15)
	elif n == "grip_click":
		held_ball.visible = true
		_refresh_tip()


func _on_right_released(n: String) -> void:
	if n == "grip_click" and held_ball.visible:
		held_ball.visible = false
		var v := right_vel * 1.4
		if v.length() < 1.0:
			v = -right.global_transform.basis.z * 3.0
		_throw_ball(held_ball.global_position, v)


func _on_left_pressed(n: String) -> void:
	if n == "ax_button":
		_clear_all()


# ---------------------------------------------------------------- PC (sem headset)

func _build_help() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	help_label = Label.new()
	help_label.position = Vector2(16, 12)
	help_label.add_theme_font_size_override("font_size", 18)
	help_label.add_theme_color_override("font_outline_color", Color.BLACK)
	help_label.add_theme_constant_override("outline_size", 6)
	help_label.text = "PINTURA VR (modo PC)\nMouse esq: pintar  |  Mouse dir: arremessar tinta\n1-9, 0: cores  |  R: arco-íris  |  Roda: tamanho\nZ: desfazer  |  C: limpar  |  S: salvar  |  Setas: olhar"
	layer.add_child(help_label)


func _mouse_hit() -> Array:
	var mp := get_viewport().get_mouse_position()
	var o := desk_cam.project_ray_origin(mp)
	var d := desk_cam.project_ray_normal(mp)
	var best: Array = []
	var best_t := INF
	for c: PaintCanvas in canvases:
		var lo := c.to_local(o)
		var ld := c.to_local(o + d) - lo
		if absf(ld.z) < 1e-5:
			continue
		var t := -lo.z / ld.z
		if t > 0.0 and t < best_t:
			var hit := lo + ld * t
			if c.contains_local(hit):
				best_t = t
				best = [c, hit]
	return best


func _unhandled_input(event: InputEvent) -> void:
	if xr_mode or demo:
		return
	if event is InputEventMouseButton and event.pressed:
		match event.button_index:
			MOUSE_BUTTON_LEFT:
				mouse_painting = true
				painting_canvas = null
			MOUSE_BUTTON_RIGHT:
				var mp := get_viewport().get_mouse_position()
				var dir := desk_cam.project_ray_normal(mp)
				_throw_ball(desk_cam.global_position + dir * 0.3, dir * 9.0 + Vector3.UP * 1.0)
			MOUSE_BUTTON_WHEEL_UP:
				brush_radius_m = minf(brush_radius_m * 1.15, 0.05)
				_update_tip_size()
			MOUSE_BUTTON_WHEEL_DOWN:
				brush_radius_m = maxf(brush_radius_m / 1.15, 0.003)
				_update_tip_size()
	elif event is InputEventMouseButton and not event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		mouse_painting = false
		painting_canvas = null
	elif event is InputEventKey and event.pressed and not event.echo:
		var k: int = event.keycode
		if k >= KEY_1 and k <= KEY_9:
			_set_color(COLORS[k - KEY_1], false)
		elif k == KEY_0:
			_set_color(COLORS[9], false)
		elif k == KEY_R:
			_set_color(color, not rainbow)
		elif k == KEY_Z:
			_undo()
		elif k == KEY_C:
			_clear_all()
		elif k == KEY_S:
			_save_all()


func _process(delta: float) -> void:
	if xr_mode or demo:
		return
	if rainbow:
		hue += delta * 0.3
	var turn := Input.get_axis("ui_left", "ui_right")
	var tilt := Input.get_axis("ui_down", "ui_up")
	if turn != 0.0 or tilt != 0.0:
		desk_cam.rotate_y(-turn * delta * 1.2)
		desk_cam.rotate_object_local(Vector3.RIGHT, tilt * delta * 0.8)
	if mouse_painting:
		var h := _mouse_hit()
		if h.is_empty():
			painting_canvas = null
			return
		var c: PaintCanvas = h[0]
		var px := c.local_to_px(h[1])
		var r := int(brush_radius_m * c.px_per_m())
		if painting_canvas != c:
			_push_undo({"type": "canvas", "canvas": c, "image": c.snapshot()})
			painting_canvas = c
			c.stamp(px, _current_color(), r)
		else:
			c.line(last_px, px, _current_color(), r)
		last_px = px


# ---------------------------------------------------------------- demonstração (para fotos)

func _wobbly(c: PaintCanvas, pts: Array, col: Color, r: int, wob := 3.0) -> void:
	for i in range(1, pts.size()):
		var a: Vector2 = pts[i - 1] + Vector2(rng.randf_range(-wob, wob), rng.randf_range(-wob, wob))
		var b: Vector2 = pts[i] + Vector2(rng.randf_range(-wob, wob), rng.randf_range(-wob, wob))
		c.line(a, b, col, r)


func _paint_landscape(c: PaintCanvas) -> void:
	var w := c.res.x
	# céu em degradê
	for y in range(0, 470, 12):
		var t := y / 470.0
		var col := Color(0.2, 0.45, 0.85).lerp(Color(0.98, 0.65, 0.45), pow(t, 1.4))
		var pts := []
		for x in range(-20, w + 40, 60):
			pts.append(Vector2(x, y + sin(x * 0.01 + y) * 4.0))
		_wobbly(c, pts, col, 13, 2.0)
	# sol
	for r in [95, 80, 62]:
		c.stamp(Vector2(720, 330), Color(1.0, 0.85 - (95 - r) * 0.004, 0.35), r)
	for i in 12:
		var a := i * TAU / 12.0
		c.line(Vector2(720, 330) + Vector2(cos(a), sin(a)) * 110, Vector2(720, 330) + Vector2(cos(a), sin(a)) * 150, Color(1, 0.8, 0.3), 6)
	# nuvens
	for cl in [Vector2(220, 140), Vector2(470, 90), Vector2(880, 160)]:
		for k in 9:
			c.stamp(cl + Vector2(rng.randf_range(-70, 70), rng.randf_range(-18, 18)), Color(1, 1, 1, 0.9), rng.randi_range(22, 34))
	# montanhas
	for m in [[Color(0.45, 0.35, 0.6), 0.006, 300.0, 40.0], [Color(0.33, 0.27, 0.5), 0.011, 360.0, 0.0]]:
		for x in range(0, w + 8, 6):
			var top: float = m[2] + sin(x * m[1] + m[3]) * 70.0 + sin(x * m[1] * 2.7) * 30.0
			c.line(Vector2(x, top), Vector2(x, 520), m[0], 5)
	# colinas verdes
	for layer in 3:
		var base := 470.0 + layer * 80.0
		var col := Color(0.35, 0.7, 0.3).lerp(Color(0.15, 0.45, 0.2), layer / 2.0)
		for x in range(0, w + 8, 7):
			var top := base + sin(x * 0.008 + layer * 2.0) * 35.0
			c.line(Vector2(x, top), Vector2(x, 770), col, 6)
	# rio
	var river := []
	for y in range(470, 780, 20):
		river.append(Vector2(420 + sin(y * 0.02) * 60 + (y - 470) * 0.6, y))
	for k in 4:
		_wobbly(c, river, Color(0.35, 0.65, 0.95).lerp(Color.WHITE, k * 0.15), 18 - k * 4, 3.0)
	# árvores
	for tx in [110, 190, 860, 950, 300]:
		var ty := 600.0 + rng.randf_range(-30, 40)
		c.line(Vector2(tx, ty), Vector2(tx, ty - 90), Color(0.4, 0.25, 0.12), 8)
		for k in 10:
			c.stamp(Vector2(tx, ty - 120) + Vector2(rng.randf_range(-40, 40), rng.randf_range(-45, 35)), Color(0.15, 0.5 + rng.randf() * 0.2, 0.2), rng.randi_range(18, 28))
	# flores
	for k in 40:
		var p := Vector2(rng.randf_range(20, w - 20), rng.randf_range(640, 760))
		c.stamp(p, [Color("f15bb5"), Color("fcbf49"), Color.WHITE, Color("e63946")][k % 4], 6)
	# pássaros
	for b in [Vector2(300, 250), Vector2(360, 220), Vector2(420, 260)]:
		c.line(b, b + Vector2(18, 10), Color(0.15, 0.15, 0.2), 3)
		c.line(b + Vector2(18, 10), b + Vector2(36, 0), Color(0.15, 0.15, 0.2), 3)


func _paint_flower(c: PaintCanvas) -> void:
	for y in range(0, 512, 14):
		var pts := []
		for x in range(-20, 560, 70):
			pts.append(Vector2(x, y))
		_wobbly(c, pts, Color(0.55, 0.85, 0.95).lerp(Color(0.95, 0.95, 0.8), y / 512.0), 10, 3.0)
	_wobbly(c, [Vector2(256, 500), Vector2(250, 420), Vector2(262, 330), Vector2(256, 260)], Color(0.2, 0.55, 0.25), 9)
	for leaf in [[Vector2(256, 400), Vector2(180, 360)], [Vector2(258, 440), Vector2(330, 400)]]:
		for k in 5:
			c.line(leaf[0], leaf[1] + Vector2(0, k * 6 - 12), Color(0.25, 0.6, 0.3), 12 - k)
	for i in 10:
		var a := i * TAU / 10.0
		var p := Vector2(256, 200) + Vector2(cos(a), sin(a)) * 80
		c.line(Vector2(256, 200), p, Color("f15bb5"), 30)
		c.stamp(p, Color("f77fc8"), 32)
	c.stamp(Vector2(256, 200), Color("fcbf49"), 42)
	for k in 20:
		c.stamp(Vector2(256, 200) + Vector2(rng.randf_range(-25, 25), rng.randf_range(-25, 25)), Color("f77f00"), 5)


func _paint_mural(c: PaintCanvas) -> void:
	# arco-íris grande
	var center := Vector2(704, 900)
	for i in 7:
		var col := Color.from_hsv(i / 7.0, 0.75, 1.0)
		var rad := 640.0 - i * 42.0
		var pts := []
		for k in range(0, 41):
			var a := PI + k * PI / 40.0
			pts.append(center + Vector2(cos(a), sin(a)) * rad)
		_wobbly(c, pts, col, 22, 2.0)
	# respingos
	var splats := [[Vector2(250, 250), Color("e63946"), 1.0], [Vector2(1150, 210), Color("4cc9f0"), 0.9],
		[Vector2(980, 520), Color("fcbf49"), 0.8], [Vector2(420, 560), Color("9b5de5"), 0.85],
		[Vector2(700, 300), Color("90be6d"), 0.6], [Vector2(1280, 600), Color("f15bb5"), 0.7],
		[Vector2(110, 560), Color("f77f00"), 0.7]]
	for s in splats:
		c.splat(s[0], s[1], s[2], rng)


func _run_demo() -> void:
	_paint_landscape(easel_canvas)
	_paint_flower(small_canvas)
	_paint_mural(mural)

	# fitas 3D no ar (espiral arco-íris)
	var s := AirStroke.new()
	add_child(s)
	for i in 220:
		var t := i / 219.0
		var a := t * TAU * 2.2
		var p := Vector3(1.3 + cos(a) * 0.3, 0.7 + t * 1.3, -1.3 + sin(a) * 0.35)
		s.add_point(p, Vector3(0, 0.022, 0), Color.from_hsv(t, 0.8, 1.0))
	var s2 := AirStroke.new()
	add_child(s2)
	for i in 160:
		var t := i / 159.0
		var p := Vector3(-0.8 + t * 1.5, 2.1 + sin(t * TAU * 1.5) * 0.18, -1.6 - t * 0.3)
		s2.add_point(p, Vector3(0, 0.018, 0.01), Color("ffd166").lerp(Color("ef476f"), t))
	var s3 := AirStroke.new()
	add_child(s3)
	for i in 120:
		var t := i / 119.0
		var a := t * TAU * 1.5
		s3.add_point(Vector3(-1.0 + cos(a) * 0.25, 1.0 + t * 0.8, -1.1 + sin(a) * 0.25), Vector3(0, 0.015, 0), Color("4cc9f0").lerp(Color("3a56d4"), t))

	# mãos posicionadas: pincel tocando a tela, paleta à esquerda
	_set_color(COLORS[0], false)
	brush_radius_m = 0.014
	_update_tip_size()
	var target := easel_canvas.px_to_global(Vector2(560, 560))
	right.global_transform = Transform3D(Basis.from_euler(Vector3(deg_to_rad(5), deg_to_rad(20), deg_to_rad(-15))), Vector3(0.2, 1.1, -0.4))
	right.global_position += target - brush_tip.global_position + Vector3(0, 0, 0.002)
	# traço vermelho que o pincel está fazendo
	_wobbly(easel_canvas, [Vector2(470, 600), Vector2(500, 585), Vector2(530, 570), Vector2(560, 560)], COLORS[0], 9, 1.0)

	left.global_transform = Transform3D(Basis.from_euler(Vector3(deg_to_rad(15), deg_to_rad(35), deg_to_rad(25))), Vector3(-0.27, 1.22, -0.22))
	var to_cam := (Vector3(0, 1.62, 0.25) - palette.global_position).normalized()
	var px_axis := Vector3.RIGHT - to_cam * Vector3.RIGHT.dot(to_cam)
	px_axis = px_axis.normalized().rotated(to_cam, deg_to_rad(-20))
	palette.global_basis = Basis(px_axis, to_cam, px_axis.cross(to_cam))
	hud.visible = false

	# bolas de tinta voando
	for b in [[Vector3(0.6, 1.9, -2.2), Color("4cc9f0")], [Vector3(-0.5, 1.7, -2.6), Color("fcbf49")], [Vector3(0.1, 2.3, -2.0), Color("f15bb5")]]:
		var ball := _sphere(0.035, b[0], b[1])
		ball.material_override.roughness = 0.15

	match shot:
		2:
			desk_cam.fov = 65
			desk_cam.look_at_from_position(Vector3(2.4, 2.1, 1.6), Vector3(-0.1, 1.2, -1.6))
		3:
			desk_cam.fov = 55
			desk_cam.look_at_from_position(Vector3(-0.05, 1.55, 0.25), Vector3(-0.22, 1.2, -0.3))
		4:
			desk_cam.fov = 60
			desk_cam.look_at_from_position(Vector3(0, 1.6, 1.2), Vector3(0, 1.5, -3.2))
			left.visible = false
			right.visible = false

	for i in 30:
		await get_tree().process_frame
	if out_path != "":
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(out_path)
		print("screenshot salvo: ", out_path)
		get_tree().quit()
