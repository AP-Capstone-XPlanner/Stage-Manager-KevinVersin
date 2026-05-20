package stage_manager.demo;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.File;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.ArrayList;

@RestController
@RequestMapping("/api/stage")
public class StageArchiveController {

    // 引入 Jackson 序列化工具
    private final ObjectMapper objectMapper = new ObjectMapper();

    // 1. 接收前端的 JSON，保存为以场景名命名的本地文件
    @PostMapping("/save")
    public ResponseEntity<String> saveStage(@RequestBody Map<String, Object> payload) {
        try {
            // 提取前端传来的场景名和道具列表
            String sceneName = (String) payload.get("sceneName");
            List<?> propsData = (List<?>) payload.get("propsData");

            // 在 Java 项目根目录生成一个 .json 文件
            File file = new File(sceneName + ".json");
            objectMapper.writerWithDefaultPrettyPrinter().writeValue(file, propsData);

            System.out.println("成功保存场景快照: " + file.getAbsolutePath());
            return ResponseEntity.ok("档案 [" + sceneName + "] 已安全写入底层服务器！");

        } catch (IOException e) {
            e.printStackTrace();
            return ResponseEntity.internalServerError().body("写入硬盘失败: " + e.getMessage());
        }
    }

    // 2. 根据前端传来的名字，去硬盘里找对应的文件并返回
    @GetMapping("/load")
    public ResponseEntity<?> loadStage(@RequestParam("name") String sceneName) {
        try {
            File file = new File(sceneName + ".json");

            // 如果文件不存在，直接报 404
            if (!file.exists()) {
                return ResponseEntity.notFound().build();
            }

            // 读取 JSON 文件内容，原封不动地还给前端
            List<?> stageData = objectMapper.readValue(file, List.class);
            System.out.println("成功读取场景快照: " + file.getAbsolutePath());

            return ResponseEntity.ok(stageData);

        } catch (IOException e) {
            e.printStackTrace();
            return ResponseEntity.internalServerError().build();
        }
    }

    // 3. 扫描本地硬盘，列出所有已保存的舞台档案名
    @GetMapping("/list")
    public ResponseEntity<List<String>> listStages() {
        List<String> fileNames = new ArrayList<>();
        // 指向当前项目运行的根目录
        File dir = new File(".");

        // 过滤出所有以 .json 结尾的文件
        File[] files = dir.listFiles((d, name) -> name.endsWith(".json"));

        if (files != null) {
            for (File file : files) {
                // 把 ".json" 后缀砍掉，只给前端返回干净的名字
                fileNames.add(file.getName().replace(".json", ""));
            }
        }
        return ResponseEntity.ok(fileNames);
    }

    // 4. 根据前端传来的名字，彻底从硬盘删除对应的 JSON 存档
    @DeleteMapping("/delete")
    public ResponseEntity<String> deleteStage(@RequestParam("name") String sceneName) {
        File file = new File(sceneName + ".json");

        if (!file.exists()) {
            return ResponseEntity.notFound().build();
        }

        // 🌟 呼叫 Java 底层文件系统的物理删除
        if (file.delete()) {
            System.out.println("💥 存档文件已被彻底粉碎: " + file.getAbsolutePath());
            return ResponseEntity.ok("档案 [" + sceneName + "] 已从服务器硬盘中永久抹去！");
        } else {
            return ResponseEntity.internalServerError().body("文件占用，删除失败");
        }
    }

}